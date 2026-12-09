pub mod android_account;
pub mod cleanup;
pub mod storage;

mod api;
mod disk;
mod locks;
pub mod notebook;
pub mod reading;
use anyhow::{bail, Context, Result};
pub use api::{Api, AssetTransfer};
use api::{Manifest, Receipt, Remote};
use base64::{engine::general_purpose::STANDARD, Engine};
use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    path::{Path, PathBuf},
};
use uuid::Uuid;

fn digest(bytes: &[u8]) -> String {
    format!("sha256:{:x}", Sha256::digest(bytes))
}
fn identifier(id: &str) -> Result<()> {
    if id.is_empty()
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        bail!("invalid resource id")
    };
    Ok(())
}
#[derive(Serialize, Deserialize, Clone)]
struct Entry {
    path: String,
    version: String,
    hash: String,
}
#[derive(Serialize, Deserialize)]
struct Pending {
    method: String,
    route: String,
    key: String,
    body: serde_json::Value,
}
#[derive(Clone, PartialEq, Serialize, Deserialize)]
struct Relocation {
    id: String,
    source: String,
    destination: String,
}
#[derive(Serialize, Deserialize)]
struct State {
    origin: String,
    vault: String,
    root: PathBuf,
    device: String,
    revision: u64,
    files: BTreeMap<String, Entry>,
    #[serde(default)]
    completed_syncs: u64,
    #[serde(default)]
    conflicts: BTreeMap<String, Conflict>,
    #[serde(default)]
    pending: Option<Pending>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    relocations: Vec<Relocation>,
}
impl State {
    fn local_owners(&self) -> BTreeMap<String, String> {
        let mut owners: BTreeMap<_, _> = self
            .files
            .iter()
            .map(|(id, e)| (e.path.clone(), id.clone()))
            .collect();
        for step in &self.relocations {
            owners.remove(&step.source);
            if !step.destination.is_empty() {
                owners.insert(step.destination.clone(), step.id.clone());
            }
        }
        owners
    }
}
#[derive(Serialize, Deserialize)]
struct Conflict {
    file_id: String,
    path: String,
}
#[derive(Serialize, Default)]
pub struct Report {
    pub device_id: String,
    pub uploaded: usize,
    pub downloaded: usize,
    pub conflicts: Vec<String>,
    pub revision: u64,
    pub scan_bytes: u64,
}
struct Sync<'a> {
    api: &'a Api,
    root: &'a Path,
    state_dir: &'a Path,
    state: State,
    report: Report,
}
impl Sync<'_> {
    fn remote_manifest(&self) -> Result<Manifest> {
        let state = &self.state;
        let full = || self.api.manifest(&state.vault, &state.device);
        if state.revision == 0 {
            return full();
        }
        let delta = match self.api.pull(&state.vault, &state.device, state.revision) {
            Ok(delta) => delta,
            Err(e)
                if e.downcast_ref::<api::HttpError>()
                    .is_some_and(|e| matches!(e.status, 404 | 405 | 409)) =>
            {
                return full()
            }
            Err(e) => return Err(e),
        };
        if delta.has_more
            || delta.from_revision != state.revision
            || delta.vault_id != state.vault
            || delta.device_id != state.device
            || delta.to_revision.checked_sub(state.revision) != Some(delta.changes.len() as u64)
        {
            return full();
        }
        let mut files: BTreeMap<String, Remote> = state
            .files
            .iter()
            .map(|(id, e)| {
                (
                    id.clone(),
                    Remote {
                        file_id: id.clone(),
                        path: e.path.clone(),
                        current_version_id: Some(e.version.clone()),
                        current_content_hash: e.hash.clone(),
                        is_deleted: false,
                    },
                )
            })
            .collect();
        for (index, change) in delta.changes.into_iter().enumerate() {
            if change.vault_revision != state.revision + index as u64 + 1
                || !matches!(
                    change.operation.as_str(),
                    "create_file"
                        | "update_file_content"
                        | "move_file"
                        | "rename_file"
                        | "delete_file"
                        | "restore_file"
                )
            {
                return full();
            }
            files.insert(
                change.file_id.clone(),
                Remote {
                    file_id: change.file_id,
                    path: change.path,
                    current_version_id: Some(change.version_id),
                    current_content_hash: change.content_hash,
                    is_deleted: change.operation == "delete_file",
                },
            );
        }
        Ok(Manifest {
            reading_locked: Vec::new(),
            reading_deferred_ids: Vec::new(),
            reading_policy: None,
            snapshot_revision: delta.to_revision,
            files: files.into_values().collect(),
        })
    }
    fn save(&self) -> Result<()> {
        disk::atomic(
            &self.state_dir.join("state.json"),
            &serde_json::to_vec(&self.state)?,
        )
    }
    fn remember(&mut self, id: String, entry: Entry) -> Result<()> {
        self.state.files.insert(id, entry);
        self.save()
    }
    fn replace(&self, path: &str, expected: Option<&str>, bytes: &[u8]) -> Result<()> {
        let _guard = locks::content(self.state_dir)?;
        disk::replace(self.root, path, expected, bytes)
    }
    fn send(
        &mut self,
        method: Method,
        suffix: &str,
        path: &str,
        base: Option<&Entry>,
        bytes: Option<&[u8]>,
    ) -> Result<()> {
        if let Some(original) = bytes.filter(|d| {
            path.to_ascii_lowercase().ends_with(".md")
                && d.windows(notebook::DRAFT_PREFIX.len())
                    .any(|w| w == notebook::DRAFT_PREFIX.as_bytes())
        }) {
            let text = std::str::from_utf8(original)?;
            if method == Method::POST {
                // Reserve the durable file identity before uploading a new offline note's images.
                self.send(Method::POST, "", path, None, Some(b""))?;
                let (id, entry) = self
                    .state
                    .files
                    .iter()
                    .find(|(_, e)| e.path == path)
                    .context("missing created note")?;
                return self.send(
                    Method::PUT,
                    &format!("/{id}/content"),
                    path,
                    Some(&entry.clone()),
                    Some(original),
                );
            }
            let id = suffix
                .trim_start_matches('/')
                .split('/')
                .next()
                .context("missing note ID")?;
            let mut resolved = text.to_string();
            for (index, prefix) in text.match_indices(notebook::DRAFT_PREFIX) {
                let tail = &text[index + prefix.len()..];
                let hash = tail
                    .get(..64)
                    .filter(|h| h.bytes().all(|b| b.is_ascii_hexdigit()))
                    .context("草稿图片链接无效")?;
                let url = format!("{}{hash}", notebook::DRAFT_PREFIX);
                let dir = self
                    .state_dir
                    .join("asset-cache")
                    .join(&digest(url.as_bytes())[7..]);
                let data = fs::read(dir.join("bytes")).context("本机缺少草稿图片")?;
                if &digest(&data)[7..] != hash {
                    bail!("草稿图片校验失败")
                }
                let media = fs::read_to_string(dir.join("type"))?;
                let remote = self.api.upload_asset(
                    &self.state.vault,
                    id,
                    &fs::read_to_string(dir.join("name"))?,
                    &media,
                    &data,
                )?;
                let cache = self
                    .state_dir
                    .join("asset-cache")
                    .join(&digest(remote.as_bytes())[7..]);
                disk::atomic(&cache.join("bytes"), &data)?;
                disk::atomic(&cache.join("type"), media.as_bytes())?;
                resolved = resolved.replace(&url, &remote);
            }
            self.replace(path, Some(&digest(original)), resolved.as_bytes())?;
            return self.send(method, suffix, path, base, Some(resolved.as_bytes()));
        }
        let mut body = json!({"device_id":self.state.device});
        if !path.is_empty() && method != Method::PUT {
            body["path"] = json!(path)
        }
        if let Some(base) = base {
            body["base_version_id"] = json!(base.version);
            body["base_path"] = json!(base.path)
        }
        if let Some(bytes) = bytes {
            body["content"] = json!(STANDARD.encode(bytes))
        };
        let route = format!("/api/v1/vaults/{}/files{suffix}", self.state.vault);
        self.state.pending = Some(Pending {
            method: method.to_string(),
            route,
            key: Uuid::new_v4().to_string(),
            body,
        });
        self.save()?;
        self.flush()
    }
    fn flush(&mut self) -> Result<()> {
        let Some(op) = self.state.pending.as_ref() else {
            return Ok(());
        };
        let response = self.api.json(
            op.method.parse()?,
            &op.route,
            Some(op.body.clone()),
            Some(&op.key),
        );
        let receipt: Receipt = match response {
            Ok(value) => serde_json::from_value(value)?,
            Err(err) => {
                if err
                    .downcast_ref::<api::HttpError>()
                    .is_some_and(|e| matches!(e.status, 400 | 403 | 404 | 409 | 413))
                {
                    self.state.pending = None;
                    self.save()?;
                }
                return Err(err);
            }
        };
        if op.method == "DELETE" {
            self.state.files.remove(&receipt.file_id);
        } else {
            if let Some(submitted) = op.body["content"].as_str() {
                let original = digest(&STANDARD.decode(submitted)?);
                if original != receipt.content_hash {
                    let file = disk::local_path(self.root, &receipt.path)?;
                    if disk::current(&file)?.is_some_and(|data| digest(&data) == original) {
                        let updated = self.api.version(
                            &self.state.vault,
                            &receipt.file_id,
                            &receipt.version_id,
                            &receipt.content_hash,
                        )?;
                        let _guard = locks::content(self.state_dir)?;
                        if let Err(e) =
                            disk::replace(self.root, &receipt.path, Some(&original), &updated)
                        {
                            if !e.is::<disk::LocalChange>() {
                                return Err(e);
                            }
                            // The receipt still confirms the submitted version. Keep the later local edit.
                        }
                    }
                }
            }
            self.state.files.insert(
                receipt.file_id,
                Entry {
                    path: receipt.path,
                    version: receipt.version_id,
                    hash: receipt.content_hash,
                },
            );
        }
        self.report.uploaded += 1;
        self.state.pending = None;
        self.save()
    }
    fn content(&self, id: &str, entry: &Entry) -> Result<Vec<u8>> {
        self.api
            .version(&self.state.vault, id, &entry.version, &entry.hash)
    }
    fn keep_conflict(&mut self, id: &str, path: &str, bytes: &[u8]) -> Result<()> {
        let copy = disk::conflict(self.root, path, bytes)?;
        self.state.conflicts.insert(
            copy.clone(),
            Conflict {
                file_id: id.to_owned(),
                path: path.to_owned(),
            },
        );
        self.save()?;
        self.report.conflicts.push(copy);
        Ok(())
    }
    fn receive_at_path(
        &mut self,
        id: &str,
        remote: &Entry,
        local_hash: Option<&str>,
        prior_hashes: &BTreeMap<String, String>,
    ) -> Result<()> {
        if local_hash == Some(&remote.hash) {
            return Ok(());
        }
        let bytes = self.content(id, remote)?;
        let _guard = locks::content(self.state_dir)?;
        if let Some(hash) = local_hash {
            if prior_hashes.get(&remote.path).map(String::as_str) != Some(hash) {
                let edited = fs::read(disk::local_path(self.root, &remote.path)?)?;
                if digest(&edited) != hash {
                    return Err(disk::LocalChange(remote.path.clone()).into());
                }
                self.keep_conflict(id, &remote.path, &edited)?;
            }
        }
        disk::replace(self.root, &remote.path, local_hash, &bytes)?;
        self.report.downloaded += 1;
        Ok(())
    }
    fn recycle(&mut self, id: &str, base: &Entry, expected: &str) -> Result<()> {
        let _guard = locks::content(self.state_dir)?;
        let path = &base.path;
        let local = disk::local_path(self.root, path)?;
        let Some(data) = disk::current(&local)? else {
            return Ok(());
        };
        if digest(&data) != expected {
            return Err(disk::LocalChange(path.to_owned()).into());
        };
        if expected != base.hash {
            self.keep_conflict(id, path, &data)?;
        }
        let dest = self
            .state_dir
            .join("trash")
            .join(Uuid::new_v4().to_string())
            .join(path);
        disk::atomic(&dest, &data)?;
        if disk::current(&local)?.as_deref() != Some(data.as_slice()) {
            return Err(disk::LocalChange(path.to_owned()).into());
        };
        fs::remove_file(local)?;
        Ok(())
    }
    fn reconcile(
        &mut self,
        r: &Remote,
        local: &mut BTreeMap<String, String>,
        remote_paths: &BTreeSet<String>,
        prior_hashes: &BTreeMap<String, String>,
    ) -> Result<()> {
        identifier(&r.file_id)?;
        disk::relative(&r.path)?;
        let previous = self.state.files.get(&r.file_id).cloned();
        if r.is_deleted {
            if let Some(base) = previous {
                if let Some(hash) = local
                    .get(&base.path)
                    .filter(|_| !remote_paths.contains(&base.path))
                {
                    self.recycle(&r.file_id, &base, hash)?;
                    local.remove(&base.path);
                }
                self.state.files.remove(&r.file_id);
                self.save()?
            };
            return Ok(());
        }
        let remote = Entry {
            path: r.path.clone(),
            version: r
                .current_version_id
                .clone()
                .context("missing current version")?,
            hash: r.current_content_hash.clone(),
        };
        let Some(mut base) = previous else {
            let present = local.remove(&r.path);
            // Matching local bytes need no disk mutation. The final checkpoint records these
            // adoptions together; interruption simply rediscovers the matching files.
            if present.as_deref() == Some(&remote.hash) {
                self.state.files.insert(r.file_id.clone(), remote);
                return Ok(());
            }
            self.receive_at_path(&r.file_id, &remote, present.as_deref(), prior_hashes)?;
            return self.remember(r.file_id.clone(), remote);
        };
        // A casing-only move may resolve both spellings to one file on Windows and macOS.
        if base.path != r.path && base.path.to_lowercase() == r.path.to_lowercase() {
            let _guard = locks::content(self.state_dir)?;
            let old = disk::local_path(self.root, &base.path)?;
            let new = disk::local_path(self.root, &r.path)?;
            if old.try_exists()? && new.try_exists()? && same_file::is_same_file(&old, &new)? {
                fs::rename(&old, &new)?;
                if let Some(hash) = local.remove(&base.path) {
                    local.insert(r.path.clone(), hash);
                }
                base.path = r.path.clone();
                self.remember(r.file_id.clone(), base.clone())?;
            }
        }
        if base.path != r.path {
            let target_hash = local.remove(&r.path);
            self.receive_at_path(&r.file_id, &remote, target_hash.as_deref(), prior_hashes)?;
            // A different ID owns the old path after a swap or path reuse. Its own manifest
            // entry consumes that scan result and preserves any offline edit at that path.
            if !remote_paths.contains(&base.path) {
                if let Some(hash) = local.remove(&base.path) {
                    self.recycle(&r.file_id, &base, &hash)?;
                }
            }
            return self.remember(r.file_id.clone(), remote);
        }
        let Some(hash) = local.remove(&base.path) else {
            let old_path = disk::local_path(self.root, &base.path)?;
            if remote.hash != base.hash || remote.version != base.version {
                let bytes = self.content(&r.file_id, &remote)?;
                self.replace(&r.path, None, &bytes)?;
                self.report.downloaded += 1;
                return self.remember(r.file_id.clone(), remote);
            };
            let candidates: Vec<String> = local
                .iter()
                .filter(|(p, h)| {
                    *h == &base.hash
                        && !remote_paths.contains(*p)
                        && !self.state.files.values().any(|e| &e.path == *p)
                })
                .map(|(p, _)| p.clone())
                .collect();
            if candidates.len() == 1 {
                let path = &candidates[0];
                self.send(
                    Method::PATCH,
                    &format!("/{}", r.file_id),
                    path,
                    Some(&base),
                    None,
                )?;
                local.remove(path);
                return Ok(());
            };
            if old_path.exists() {
                return Err(disk::LocalChange(base.path.clone()).into());
            }
            self.send(
                Method::DELETE,
                &format!("/{}", r.file_id),
                "",
                Some(&base),
                None,
            )?;
            return Ok(());
        };
        if hash == remote.hash && base.version == remote.version {
            return Ok(());
        };
        if hash == remote.hash {
            return self.remember(r.file_id.clone(), remote);
        };
        if hash == base.hash {
            let data = self.content(&r.file_id, &remote)?;
            self.replace(&r.path, Some(&hash), &data)?;
            self.report.downloaded += 1;
            return self.remember(r.file_id.clone(), remote);
        };
        let mut data = fs::read(disk::local_path(self.root, &r.path)?)?;
        if digest(&data) != hash {
            return Err(disk::LocalChange(r.path.clone()).into());
        };
        if remote.hash != base.hash {
            let theirs = self.content(&r.file_id, &remote)?;
            let merged = if r.path.to_ascii_lowercase().ends_with(".xmind") {
                None
            } else {
                match self.content(&r.file_id, &base) {
                    Ok(ancestor) => diffy::merge_bytes(&ancestor, &data, &theirs).ok(),
                    Err(err)
                        if err
                            .downcast_ref::<api::HttpError>()
                            .is_some_and(|e| e.status == 404) =>
                    {
                        None
                    }
                    Err(err) => return Err(err),
                }
            };
            if let Some(merged) = merged {
                self.replace(&r.path, Some(&hash), &merged)?;
                data = merged;
            } else {
                let _guard = locks::content(self.state_dir)?;
                if disk::current(&disk::local_path(self.root, &r.path)?)?.as_deref() != Some(&data)
                {
                    return Err(disk::LocalChange(r.path.clone()).into());
                }
                self.keep_conflict(&r.file_id, &r.path, &data)?;
                disk::replace(self.root, &r.path, Some(&hash), &theirs)?;
                return self.remember(r.file_id.clone(), remote);
            }
        };
        self.send(
            Method::PUT,
            &format!("/{}/content", r.file_id),
            &remote.path,
            Some(&remote),
            Some(&data),
        )
    }
}

pub fn synchronize(
    origin: &str,
    token: &str,
    vault: &str,
    root: &Path,
    state_dir: &Path,
) -> Result<Report> {
    synchronize_while(origin, token, vault, root, state_dir, || true)
}

fn deferred_by_reading(err: &anyhow::Error) -> bool {
    err.downcast_ref::<api::HttpError>()
        .is_some_and(|response| {
            response.status == 423
                || matches!(
                    response.code.as_deref(),
                    Some("READING_CONFIRM_EXPOSURE" | "READING_SHARES")
                )
        })
}

/// Finish the current file operation before yielding a stopped background job.
pub fn synchronize_while(
    origin: &str,
    token: &str,
    vault: &str,
    root: &Path,
    state_dir: &Path,
    active: impl Fn() -> bool,
) -> Result<Report> {
    synchronize_granted(origin, token, vault, root, state_dir, "", active)
}
pub(crate) fn synchronize_granted(
    origin: &str,
    token: &str,
    vault: &str,
    root: &Path,
    state_dir: &Path,
    grants: &str,
    active: impl Fn() -> bool,
) -> Result<Report> {
    let check = || {
        if active() {
            Ok(())
        } else {
            bail!("同步任务已停止")
        }
    };
    check()?;
    identifier(vault)?;
    let root = root.canonicalize().context("打开本地目录")?;
    if !root.is_dir() {
        bail!("请选择已有目录")
    };
    fs::create_dir_all(state_dir)?;
    let state_dir = state_dir.canonicalize()?;
    if state_dir.starts_with(&root) || root.starts_with(&state_dir) {
        bail!("同步状态目录与笔记目录必须相互独立")
    };
    let _guards = locks::begin_sync(&state_dir)?;
    anyhow::ensure!(!cleanup::paused(&state_dir)?, "已暂停此库，请从本机副本列表重新下载");
    let saved_state = disk::current(&state_dir.join("state.json"))?;
    if saved_state.is_none() {
        if let Some(bytes) = disk::current(&state_dir.join("fresh-copy"))? {
            let expected: PathBuf = serde_json::from_slice(&bytes)?;
            anyhow::ensure!(root == expected, "请使用新的重新下载目录：{}", expected.display());
        }
        cleanup::register(&state_dir, &root, origin)?;
    }
    let api = Api::with_grants(origin, token, grants)?;
    {
        let _guard = locks::content(&state_dir)?;
        notebook::Notebook::recover_batch(&root, &state_dir)?;
    }
    let state: State = match saved_state {
        Some(bytes) => serde_json::from_slice(&bytes)?,
        None => State {
            origin: origin.into(),
            vault: vault.into(),
            root: root.clone(),
            device: api.device()?,
            revision: 0,
            completed_syncs: 0,
            files: BTreeMap::new(),
            conflicts: BTreeMap::new(),
            pending: None,
            relocations: Vec::new(),
        },
    };
    if state.origin != origin || state.vault != vault || state.root != root {
        bail!("已有状态绑定到另一个 Vault 或目录")
    };
    let mut sync = Sync {
        api: &api,
        root: &root,
        state_dir: &state_dir,
        report: Report {
            device_id: state.device.clone(),
            revision: state.revision,
            ..Report::default()
        },
        state,
    };
    match sync_pass(&mut sync, check) {
        // A save won the local compare-and-replace. Keep the confirmed base and cursor for retry.
        Err(error) if error.is::<disk::LocalChange>() => sync.save()?,
        result => result?,
    }
    Ok(sync.report)
}

fn sync_pass(sync: &mut Sync<'_>, check: impl Fn() -> Result<()>) -> Result<()> {
    let root = sync.root;
    let state_dir = sync.state_dir;
    check()?;
    if let Err(e) = sync.flush() {
        if !deferred_by_reading(&e) {
            return Err(e);
        }
        // The local bytes and last confirmed base survive. Reconcile recreates the operation on unlock.
        sync.state.pending = None;
    }
    let mut deferred_ids = BTreeSet::new();
    let mut index = 0;
    while let Some(step) = sync.state.relocations.get(index).cloned() {
        check()?;
        if deferred_ids.contains(&step.id) {
            index += 1;
            continue;
        }
        if let Some(base) = sync
            .state
            .files
            .get(&step.id)
            .filter(|f| f.path == step.source)
            .cloned()
        {
            let method = if step.destination.is_empty() {
                Method::DELETE
            } else {
                Method::PATCH
            };
            if let Err(err) = sync.send(
                method,
                &format!("/{}", step.id),
                &step.destination,
                Some(&base),
                None,
            ) {
                if deferred_by_reading(&err) {
                    sync.state.pending = None;
                    deferred_ids.insert(step.id);
                    index += 1;
                    sync.save()?;
                    continue;
                }
                if !err
                    .downcast_ref::<api::HttpError>()
                    .is_some_and(|e| matches!(e.status, 404 | 409))
                {
                    return Err(err);
                }
                // Preserve the confirmed identity at its remote path on a concurrent edit or an occupied target.
                // Normal reconciliation will then adopt or preserve the offline destination separately.
                let old_path = disk::local_path(root, &base.path)?;
                if !old_path.try_exists()? {
                    let original = sync.content(&step.id, &base)?;
                    sync.replace(&base.path, None, &original)?;
                }
            }
        }
        sync.state.relocations.remove(index);
        sync.save()?;
    }
    sync.save()?;
    let cache_path = state_dir.join("scan-cache.json");
    let old_cache = disk::current(&cache_path)?
        .and_then(|data| serde_json::from_slice(&data).ok())
        .unwrap_or_default();
    let manifest = sync.remote_manifest()?;
    let mut skipped: BTreeSet<_> = manifest
        .reading_deferred_ids
        .iter()
        .filter_map(|id| sync.state.files.get(id).map(|e| e.path.clone()))
        .collect();
    // A queued rename may give a protected file an ordinary-looking local name.
    for step in &sync.state.relocations {
        skipped.insert(step.source.clone());
        if !step.destination.is_empty() {
            skipped.insert(step.destination.clone());
        }
    }
    let mut aliases = serde_json::Map::new();
    for p in &skipped {
        if !manifest
            .reading_locked
            .iter()
            .any(|r| reading::contains(r, p))
        {
            aliases.insert(reading::scope_key(p), true.into());
        }
    }
    for (copy, conflict) in &sync.state.conflicts {
        if manifest.reading_deferred_ids.contains(&conflict.file_id) {
            skipped.insert(copy.clone());
            aliases.insert(reading::scope_key(copy), true.into());
        }
    }
    let deferred_path = state_dir.join("reading-deferred.json");
    {
        let _guard = locks::content(state_dir)?;
        if let Some(policy) = &manifest.reading_policy {
            reading::cache_policy(state_dir, policy)?;
        }
        if !aliases.is_empty() {
            let mut pending: serde_json::Map<String, serde_json::Value> =
                disk::current(&deferred_path)?
                    .map(|v| serde_json::from_slice(&v))
                    .transpose()?
                    .unwrap_or_default();
            pending.extend(aliases.clone());
            disk::atomic(&deferred_path, &serde_json::to_vec(&pending)?)?;
        }
    }
    let (mut local, cache, bytes_read) =
        disk::scan_for_sync(root, state_dir, &old_cache, |path| {
            !skipped.contains(path)
                && !manifest
                    .reading_locked
                    .iter()
                    .any(|rule| reading::contains(rule, path))
        })?;
    sync.report.scan_bytes = bytes_read;
    let paths: BTreeSet<_> = manifest
        .files
        .iter()
        .filter(|r| !r.is_deleted)
        .map(|r| r.path.clone())
        .collect();
    let prior_hashes = sync
        .state
        .files
        .values()
        .map(|entry| (entry.path.clone(), entry.hash.clone()))
        .collect();
    for remote in &manifest.files {
        check()?;
        if !deferred_ids.contains(&remote.file_id) {
            sync.reconcile(remote, &mut local, &paths, &prior_hashes)?;
        }
    }
    for (path, hash) in local {
        check()?;
        let bytes = fs::read(disk::local_path(root, &path)?)?;
        if digest(&bytes) != hash {
            return Err(disk::LocalChange(path).into());
        };
        sync.send(Method::POST, "", &path, None, Some(&bytes))?;
    }
    if deferred_path.exists() {
        let _guard = locks::content(state_dir)?;
        disk::atomic(&deferred_path, &serde_json::to_vec(&aliases)?)?;
    }
    sync.state.revision = if manifest.reading_locked.is_empty() && deferred_ids.is_empty() {
        manifest.snapshot_revision
    } else {
        0
    };
    sync.report.revision = manifest.snapshot_revision;
    if cache != old_cache {
        disk::atomic(&cache_path, &serde_json::to_vec(&cache)?)?;
    }
    // Batch writes take the same vault lock. A later completed pass has seen those writes.
    if sync.report.conflicts.is_empty() && sync.state.relocations.is_empty() {
        sync.state.completed_syncs += 1;
    }
    sync.save()?;
    Ok(())
}
