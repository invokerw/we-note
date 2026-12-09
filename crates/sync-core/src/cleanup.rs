//! Device-local copy management. Cloud deletion is a separate, authenticated operation.
use crate::{disk, identifier, storage, State};
use anyhow::{bail, ensure, Context, Result};
use fs2::FileExt;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet},
    fs::{self, File},
    io,
    path::{Path, PathBuf},
};
use walkdir::WalkDir;

const DETACHED: &str = "detached-copy.json";
#[derive(Default, Serialize, Deserialize)]
struct Account {
    email: String,
    origin: String,
    names: BTreeMap<String, String>,
}
#[derive(Serialize, Deserialize)]
struct Registration {
    root: PathBuf,
    origin: String,
}

pub(crate) fn register(state_dir: &Path, root: &Path, origin: &str) -> Result<()> {
    let path = state_dir.join("copy-location.json");
    let bytes = serde_json::to_vec(&Registration {
        root: root.into(),
        origin: origin.into(),
    })?;
    if disk::current(&path)?.as_deref() != Some(bytes.as_slice()) {
        disk::atomic(&path, &bytes)?;
    }
    Ok(())
}
#[derive(Serialize, Deserialize)]
struct Detached {
    root: PathBuf,
    origin: String,
    name: String,
    complete: bool,
}
#[derive(Clone, Serialize)]
pub struct CopyInfo {
    pub key: String,
    pub owner: String,
    pub account: String,
    pub origin: String,
    pub vault: String,
    pub name: String,
    pub path: PathBuf,
    pub external: bool,
    pub bytes: u64,
    pub risks: Vec<String>,
    pub stamp: String,
    pub paused: bool,
    pub problem: Option<String>,
    #[serde(skip)]
    state_dir: PathBuf,
    #[serde(skip)]
    managed: bool,
}
#[derive(Clone, Deserialize, Serialize)]
pub struct Selection {
    pub key: String,
    pub stamp: String,
}

fn file_lock(path: &Path, exclusive: bool) -> Result<File> {
    let f = fs::OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(path)?;
    if exclusive {
        FileExt::try_lock_exclusive(&f)
    } else {
        FileExt::try_lock_shared(&f)
    }
    .context("笔记库正在使用，请稍后重试")?;
    Ok(f)
}
pub fn activity(data: &Path) -> Result<File> {
    fs::create_dir_all(data)?;
    file_lock(&data.join(".copy-maintenance.lock"), false)
}
fn maintenance(data: &Path) -> Result<File> {
    fs::create_dir_all(data)?;
    file_lock(&data.join(".copy-maintenance.lock"), true)
}
fn read_account(path: &Path) -> Result<Account> {
    Ok(disk::current(&path.join("catalog.json"))?
        .map(|b| serde_json::from_slice(&b))
        .transpose()?
        .unwrap_or_default())
}
pub fn remember_account(
    data: &Path,
    owner: &str,
    email: &str,
    origin: &str,
    vaults: &serde_json::Value,
) -> Result<()> {
    identifier(owner)?;
    let _guard = activity(data)?;
    let path = data.join("accounts").join(owner);
    fs::create_dir_all(&path)?;
    let _catalog = file_lock(&path.join("catalog.lock"), true)?;
    let mut record = read_account(&path)?;
    record.email = email.to_owned();
    record.origin = origin.trim_end_matches('/').into();
    for v in vaults.as_array().into_iter().flatten() {
        if let (Some(id), Some(name)) = (v["id"].as_str(), v["name"].as_str()) {
            identifier(id)?;
            if name.is_empty() {
                record.names.entry(id.into()).or_insert_with(|| id.into());
            } else {
                record.names.insert(id.into(), name.into());
            }
        }
    }
    let bytes = serde_json::to_vec(&record)?;
    let file = path.join("catalog.json");
    if disk::current(&file)?.as_deref() != Some(bytes.as_slice()) {
        disk::atomic(&file, &bytes)?;
    }
    Ok(())
}
fn dirs(path: &Path) -> Result<Vec<PathBuf>> {
    if !path.try_exists()? {
        return Ok(Vec::new());
    }
    ensure!(
        fs::symlink_metadata(path)?.is_dir(),
        "目录已变更：{}",
        path.display()
    );
    let mut items = Vec::new();
    for entry in fs::read_dir(path)? {
        let e = entry?;
        if e.file_type()?.is_dir() {
            items.push(e.path());
        }
    }
    items.sort();
    Ok(items)
}
fn label(path: &Path) -> Result<&str> {
    path.file_name()
        .and_then(|v| v.to_str())
        .context("无法识别存储目录名称")
}
pub fn accounts(data: &Path) -> Result<Vec<String>> {
    dirs(&data.join("accounts"))?
        .iter()
        .map(|p| {
            let a = read_account(p)?;
            Ok(if a.email.is_empty() {
                label(p)?.into()
            } else {
                format!("{} · {}", a.email, a.origin)
            })
        })
        .collect()
}
pub fn paused(dir: &Path) -> Result<bool> {
    Ok(dir.join(DETACHED).try_exists()?)
}
fn discover(data: &Path, scope: Option<&str>) -> Result<Vec<CopyInfo>> {
    let mut registry = BTreeMap::new();
    let mut candidates = Vec::new();
    for path in dirs(&data.join("accounts"))? {
        let owner = label(&path)?.to_owned();
        registry.insert(owner.clone(), read_account(&path)?);
        if scope.is_some_and(|s| s != owner) {
            continue;
        }
        for generation in dirs(&path)? {
            if uuid::Uuid::parse_str(label(&generation)?).is_ok() {
                candidates.extend(
                    dirs(&generation)?
                        .into_iter()
                        .map(|d| (d, Some(owner.clone()))),
                );
            }
        }
    }
    candidates.extend(dirs(data)?.into_iter().map(|d| (d, None)));
    let mut result = Vec::new();
    for (dir, managed_owner) in candidates {
        let vault = label(&dir)?;
        let detached: Option<Detached> = disk::current(&dir.join(DETACHED))?
            .map(|b| serde_json::from_slice(&b))
            .transpose()?;
        let (root, origin) = if let Some(d) = &detached {
            (d.root.clone(), d.origin.clone())
        } else if let Some(b) = disk::current(&dir.join("state.json"))? {
            let state: State = serde_json::from_slice(&b).context("无法读取本机笔记库记录")?;
            ensure!(state.vault == vault, "笔记库记录已移动");
            (state.root, state.origin)
        } else if let Some(b) = disk::current(&dir.join("copy-location.json"))? {
            let registration: Registration = serde_json::from_slice(&b)?;
            (registration.root, registration.origin)
        } else {
            continue;
        };
        identifier(vault)?;
        let managed = managed_owner.is_some();
        let owner = managed_owner.unwrap_or_else(|| {
            let mut owners = registry.iter().filter(|(_, a)| {
                a.origin == origin.trim_end_matches('/') && a.names.contains_key(vault)
            });
            match (owners.next(), owners.next()) {
                (Some((id, _)), None) => id.clone(),
                _ => String::new(),
            }
        });
        if scope.is_some_and(|s| s != owner) {
            continue;
        }
        let account = registry.get(&owner);
        let name = detached
            .as_ref()
            .map(|r| r.name.clone())
            .or_else(|| account.and_then(|a| a.names.get(vault).cloned()))
            .unwrap_or_else(|| {
                root.file_name()
                    .and_then(|s| s.to_str())
                    .unwrap_or(vault)
                    .trim_end_matches(&format!(" [{vault}]"))
                    .to_owned()
            });
        let key = crate::digest(&serde_json::to_vec(&(&dir, &owner, &origin, &root))?);
        let private_marker = dir
            .parent()
            .context("缺少存储位置")?
            .join("private-root.json");
        let private = root == data.canonicalize()?.join("notebooks").join(vault)
            || (managed
                && disk::current(&private_marker)?
                    .map(|b| serde_json::from_slice::<PathBuf>(&b))
                    .transpose()?
                    .as_deref()
                    .is_some_and(|p| Some(p) == root.parent()));
        let mut item = CopyInfo {
            key,
            owner: owner.clone(),
            account: account
                .map(|a| a.email.clone())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| {
                    if owner.is_empty() {
                        "旧版本机副本".into()
                    } else {
                        owner
                    }
                }),
            origin,
            vault: vault.into(),
            name,
            path: root,
            external: !private,
            bytes: 0,
            risks: Vec::new(),
            stamp: String::new(),
            paused: detached.as_ref().is_some_and(|d| d.complete),
            problem: None,
            state_dir: dir,
            managed,
        };
        if let Err(e) = verify_root(&item, data) {
            item.problem = Some(format!("{e:#}"));
        }
        result.push(item);
    }
    Ok(result)
}
fn verify_root(item: &CopyInfo, data: &Path) -> Result<()> {
    let root = &item.path;
    let removed_root = item.paused
        && (item.managed || !item.external)
        && fs::symlink_metadata(root).is_err_and(|e| e.kind() == io::ErrorKind::NotFound);
    ensure!(
        root.is_absolute()
            && (removed_root || root.canonicalize().ok().as_ref() == Some(root) && root.is_dir()),
        "目录已移动或无法访问：{}",
        root.display()
    );
    if item.managed {
        storage::verify_copy(data, &item.owner, &item.vault, &item.state_dir, root)?;
    }
    if item.external {
        ensure!(
            !data.starts_with(root) && !root.starts_with(data),
            "笔记目录与应用数据重叠"
        );
    }
    Ok(())
}
#[derive(Default)]
struct Files {
    notes: BTreeMap<String, String>,
    retained: BTreeSet<String>,
    private_dirs: BTreeSet<String>,
    private_links: BTreeMap<String, PathBuf>,
    state: BTreeMap<String, String>,
    bytes: u64,
    risks: BTreeSet<String>,
}
fn hash(path: &Path) -> Result<String> {
    let mut h = Sha256::new();
    io::copy(&mut File::open(path)?, &mut h)?;
    Ok(format!("sha256:{:x}", h.finalize()))
}
fn files(item: &CopyInfo) -> Result<Files> {
    let mut files = Files::default();
    let state: Option<State> = disk::current(&item.state_dir.join("state.json"))?
        .map(|v| serde_json::from_slice(&v))
        .transpose()?;
    let mut known = BTreeMap::new();
    if let Some(state) = &state {
        for (path, id) in state.local_owners() {
            if let Some(e) = state.files.get(&id) {
                known.insert(path, Some(e.hash.as_str()));
            }
        }
        for path in state.conflicts.keys() {
            known.insert(path.clone(), None);
        }
        if state.pending.is_some() || !state.relocations.is_empty() {
            files.risks.insert("有待同步的操作".into());
        }
    }
    for (base, internal) in [(&item.path, false), (&item.state_dir, true)] {
        for entry in WalkDir::new(base)
            .min_depth(1)
            .follow_links(false)
            .into_iter()
            .filter_entry(|e| internal || !item.external || e.file_name() != ".git")
        {
            let e = entry?;
            let rel = e
                .path()
                .strip_prefix(base)?
                .to_str()
                .context("文件名无法读取")?
                .replace(std::path::MAIN_SEPARATOR, "/");
            if e.file_type().is_dir() {
                if !internal && !item.external {
                    files.private_dirs.insert(rel);
                }
                continue;
            }
            if internal
                && (matches!(
                    rel.as_str(),
                    DETACHED | "lock" | "sync.lock" | "content.lock" | "fresh-copy"
                ) || rel.ends_with(".lock"))
            {
                continue;
            }
            if !e.file_type().is_file() {
                if !internal && !item.external {
                    ensure!(e.file_type().is_symlink(), "有无法识别的特殊文件：{rel}");
                    files
                        .private_links
                        .insert(rel.clone(), fs::read_link(e.path())?);
                    files
                        .risks
                        .insert(format!("移除本机链接，保留目标文件 · {rel}"));
                } else if !internal {
                    files.retained.insert(rel.clone());
                    files.risks.insert(format!("保留链接或特殊文件 · {rel}"));
                }
                continue;
            }
            let normalized =
                unicode_normalization::UnicodeNormalization::nfc(rel.as_str()).collect::<String>();
            let tracked = known.get(&normalized);
            if !internal && item.external && tracked.is_none() {
                files.risks.insert(format!("仅在本机，保留原文件 · {rel}"));
                files.retained.insert(rel);
                continue;
            }
            let digest = hash(e.path())?;
            files.bytes += e.metadata()?.len();
            if internal {
                if rel.starts_with("pending-attachments/")
                    || rel.starts_with("trash/")
                    || rel.starts_with("asset-cache/") && rel.ends_with("/name")
                {
                    files.risks.insert(format!("本机附件或回收站 · {rel}"));
                }
                files.state.insert(rel, digest);
            } else {
                if tracked.copied().flatten() != Some(digest.as_str()) {
                    files.risks.insert(format!("未同步或冲突 · {rel}"));
                }
                files.notes.insert(rel, digest);
            }
        }
    }
    for name in known.keys() {
        if !disk::local_path(&item.path, name)?.try_exists()? {
            files.risks.insert(format!("本机已移除 · {name}"));
        }
    }
    Ok(files)
}
fn inspect(item: &mut CopyInfo) -> Result<Files> {
    let f = files(item)?;
    item.bytes = f.bytes;
    item.risks = f.risks.iter().cloned().collect();
    item.stamp = crate::digest(&serde_json::to_vec(&(
        &item.key,
        &f.notes,
        &f.state,
        &f.retained,
        &f.private_dirs,
        &f.private_links,
        item.paused,
    ))?);
    Ok(f)
}
pub fn inventory(data: &Path, scope: Option<&str>) -> Result<Vec<CopyInfo>> {
    let mut items = discover(data, scope)?;
    for item in &mut items {
        if item.problem.is_none() && !item.paused {
            if let Err(e) = inspect(item) {
                item.problem = Some(format!("{e:#}"));
            }
        }
    }
    Ok(items)
}
fn selected(data: &Path, scope: Option<&str>, key: &str) -> Result<CopyInfo> {
    discover(data, scope)?
        .into_iter()
        .find(|c| c.key == key)
        .context("本机副本已变化，请重新预览")
}
fn write_detached(item: &CopyInfo, complete: bool) -> Result<()> {
    disk::atomic(
        &item.state_dir.join(DETACHED),
        &serde_json::to_vec(&Detached {
            root: item.path.clone(),
            origin: item.origin.clone(),
            name: item.name.clone(),
            complete,
        })?,
    )
}
fn remove_locked(data: &Path, mut item: CopyInfo, stamp: &str) -> Result<()> {
    verify_root(&item, data)?;
    distinct_root(data, &item)?;
    let _guard = file_lock(&item.state_dir.join("lock"), true)?;
    ensure!(!item.paused, "副本已清理");
    let f = inspect(&mut item)?;
    ensure!(
        item.stamp == stamp && !stamp.is_empty(),
        "文件已变化，请重新预览后确认"
    );
    write_detached(&item, false)?;
    let mut emptied: BTreeSet<_> = f.private_dirs.iter().map(|p| item.path.join(p)).collect();
    for (name, target) in &f.private_links {
        let link = item.path.join(name);
        let parent = link.parent().context("链接缺少父目录")?;
        ensure!(
            parent.canonicalize()? == parent && fs::read_link(&link)? == *target,
            "链接已变化：{name}"
        );
        #[cfg(windows)]
        {
            use std::os::windows::fs::FileTypeExt;
            if fs::symlink_metadata(&link)?.file_type().is_symlink_dir() {
                fs::remove_dir(link)?;
                continue;
            }
        }
        fs::remove_file(link)?;
    }
    for (name, expected) in &f.notes {
        let path = item.path.join(name);
        ensure!(
            path.canonicalize()? == path && hash(&path)? == *expected,
            "文件已变化：{name}"
        );
        fs::remove_file(&path)?;
        for dir in path.ancestors().skip(1).take_while(|p| *p != item.path) {
            emptied.insert(dir.to_owned());
        }
    }
    for dir in emptied.iter().rev() {
        remove_empty(dir)?;
    }
    // Keep the lock inode and the sync binding until physical cleanup succeeds. A partial failure stays paused.
    for entry in fs::read_dir(&item.state_dir)? {
        let e = entry?;
        let name = e.file_name();
        if name == DETACHED || name == "lock" || name == "state.json" {
            continue;
        }
        if e.file_type()?.is_dir() {
            fs::remove_dir_all(e.path())?;
        } else {
            fs::remove_file(e.path())?;
        }
    }
    if item.state_dir.join("state.json").try_exists()? {
        fs::remove_file(item.state_dir.join("state.json"))?;
    }
    let parent = item.state_dir.parent().context("缺少同步目录")?;
    if disk::current(&parent.join("recent-vault"))?.as_deref() == Some(item.vault.as_bytes()) {
        fs::remove_file(parent.join("recent-vault"))?;
    }
    write_detached(&item, true)?;
    if item.managed || !item.external {
        remove_empty(&item.path)?;
    }
    Ok(())
}
fn remove_empty(path: &Path) -> Result<()> {
    if path.is_dir() && fs::read_dir(path)?.next().is_none() {
        fs::remove_dir(path)?;
    }
    Ok(())
}
pub fn remove_copy(data: &Path, scope: Option<&str>, key: &str, stamp: &str) -> Result<()> {
    let _guard = maintenance(data)?;
    remove_locked(data, selected(data, scope, key)?, stamp)
}
pub fn resume_copy(data: &Path, scope: Option<&str>, key: &str) -> Result<PathBuf> {
    let _guard = maintenance(data)?;
    let item = selected(data, scope, key)?;
    ensure!(item.paused, "请先完成清理");
    if let Err(error) = verify_root(&item, data) {
        // A crash may leave the committed manifest and the old pause record on opposite sides of the rename.
        if !item.managed {
            return Err(error);
        }
        let bytes = disk::current(&item.state_dir.join("fresh-copy"))?.ok_or(error)?;
        let fresh: PathBuf = serde_json::from_slice(&bytes)?;
        storage::verify_copy(data, &item.owner, &item.vault, &item.state_dir, &fresh)?;
        ensure!(
            fresh.canonicalize()? == fresh && fs::read_dir(&fresh)?.next().is_none(),
            "重新下载目录已变更"
        );
        register(&item.state_dir, &fresh, &item.origin)?;
        fs::remove_file(item.state_dir.join(DETACHED))?;
        return Ok(fresh);
    }
    if !item.path.try_exists()? {
        fs::create_dir(&item.path)?;
    }
    let root = if fs::read_dir(&item.path)?.next().is_none() {
        item.path.clone()
    } else if item.managed {
        storage::fresh_folder(data, &item.owner, &item.vault, &item.state_dir, &item.path)?
    } else {
        // Flat clients bind a user-selected folder directly. Start clean without touching the retained files.
        let fresh = tempfile::Builder::new()
            .prefix(&format!("WeNote-{}-", item.vault))
            .tempdir_in(&item.path)?;
        fresh.keep()
    };
    disk::atomic(
        &item.state_dir.join("fresh-copy"),
        &serde_json::to_vec(&root)?,
    )?;
    register(&item.state_dir, &root, &item.origin)?;
    fs::remove_file(item.state_dir.join(DETACHED))?;
    Ok(root)
}

pub fn preview_stamp(items: &[CopyInfo], accounts: &[String]) -> Result<String> {
    Ok(crate::digest(&serde_json::to_vec(&(items, accounts))?))
}
fn distinct_root(data: &Path, item: &CopyInfo) -> Result<()> {
    for other in discover(data, None)? {
        if item.key != other.key
            && !other.paused
            && (other.path.starts_with(&item.path) || item.path.starts_with(other.path))
        {
            bail!(
                "同一目录还绑定了其他笔记库，请先重新定位：{}",
                item.path.display()
            );
        }
    }
    Ok(())
}
pub fn reset_device(data: &Path, stamp: &str, external: &BTreeSet<String>) -> Result<()> {
    reset_device_with(data, stamp, external, || Ok(()))
}
pub fn reset_device_with(
    data: &Path,
    stamp: &str,
    external: &BTreeSet<String>,
    stop_background: impl FnOnce() -> Result<()>,
) -> Result<()> {
    let _guard = maintenance(data)?;
    let items = inventory(data, None)?;
    ensure!(
        preview_stamp(&items, &accounts(data)?)? == stamp,
        "本机数据已变化，请重新预览"
    );
    ensure!(
        external.iter().all(|key| items
            .iter()
            .any(|i| i.external && i.key == *key && i.problem.is_none())),
        "所选目录已变化"
    );
    for item in &items {
        if !item.paused && (!item.external || external.contains(&item.key)) {
            ensure!(
                item.problem.is_none(),
                "{} 无法清理，请重新定位目录",
                item.name
            );
            distinct_root(data, item)?;
        }
    }
    stop_background()?;
    for item in &items {
        if !item.paused && (!item.external || external.contains(&item.key)) {
            remove_locked(data, item.clone(), &item.stamp)?;
        }
    }
    for item in &items {
        if item.managed
            && item.problem.is_none()
            && (!item.external || external.contains(&item.key))
        {
            storage::forget_copy(data, &item.owner, &item.vault, &item.state_dir, &item.path)?;
        }
        if !item.managed && item.state_dir.is_dir() {
            fs::remove_dir_all(&item.state_dir)?;
        }
        if !item.external {
            remove_empty(&item.path)?;
        }
    }
    for dir in ["accounts", "reading-epochs"] {
        let path = data.join(dir);
        if path.is_dir() {
            fs::remove_dir_all(path)?;
        }
    }
    if data.join("recent-vault").is_file() {
        fs::remove_file(data.join("recent-vault"))?;
    }
    remove_empty(&data.join("notebooks"))?;
    Ok(())
}
/// Build an ordinary, uncompressed tar archive without loading attachments into the WebView.
pub fn export_copy(
    data: &Path,
    scope: Option<&str>,
    key: &str,
    stamp: &str,
    destination: &Path,
    grants: Option<String>,
) -> Result<PathBuf> {
    let _guard = maintenance(data)?;
    let mut item = selected(data, scope, key)?;
    verify_root(&item, data)?;
    ensure!(!item.paused, "本机副本已清理");
    let _book_lock = file_lock(&item.state_dir.join("lock"), true)?;
    let f = inspect(&mut item)?;
    ensure!(stamp == item.stamp, "文件已变化，请重新预览");
    fs::create_dir_all(destination)?;
    let dest = destination.canonicalize()?;
    ensure!(
        !dest.starts_with(&item.path) && !dest.starts_with(&item.state_dir),
        "请选择笔记库以外的导出位置"
    );
    let book = crate::notebook::Notebook {
        completed_syncs_at_open: 0,
        grants: grants.unwrap_or_default(),
        state_dir: item.state_dir.clone(),
        root: item.path.clone(),
        origin: item.origin.clone(),
        vault: item.vault.clone(),
    };
    let policy = book.reading_state("")?;
    ensure!(
        !policy["rules"]
            .as_array()
            .into_iter()
            .flatten()
            .any(|r| r["open"] != true)
            && policy["deferred"].as_object().is_none_or(|r| r.is_empty()),
        "请先解锁受保护的笔记，再导出本机副本"
    );
    let mut temp = tempfile::NamedTempFile::new_in(&dest)?;
    {
        let mut archive = tar::Builder::new(temp.as_file_mut());
        for name in f.notes.keys().chain(f.retained.iter()) {
            let path = item.path.join(name);
            if !fs::symlink_metadata(&path)?.is_file() {
                continue;
            }
            ensure!(path.canonicalize()? == path, "文件已移动，请重新预览");
            book.check_reading(name)?;
            archive.append_path_with_name(&path, Path::new("笔记").join(name))?;
        }
        for name in f
            .state
            .keys()
            .filter(|p| p.starts_with("asset-cache/") || p.starts_with("trash/"))
        {
            let path = item.state_dir.join(name);
            ensure!(
                path.canonicalize()? == item.state_dir.canonicalize()?.join(name),
                "附件已移动，请重新预览"
            );
            archive.append_path_with_name(path, Path::new("本地附件与回收站").join(name))?;
        }
        archive.finish()?;
    }
    temp.as_file().sync_all()?;
    let path = dest.join(format!(
        "WeNote-{}-{}.tar",
        item.vault,
        uuid::Uuid::new_v4().simple()
    ));
    temp.persist_noclobber(&path)?;
    Ok(path)
}

pub fn account_for(data: &Path, origin: &str, email: &str) -> Result<Option<String>> {
    for dir in dirs(&data.join("accounts"))? {
        let a = read_account(&dir)?;
        if a.origin == origin.trim_end_matches('/') && a.email.eq_ignore_ascii_case(email) {
            return Ok(Some(label(&dir)?.to_owned()));
        }
    }
    Ok(None)
}
pub fn paused_vaults(data: &Path, owner: &str) -> Result<Vec<String>> {
    Ok(discover(data, Some(owner))?
        .into_iter()
        .filter(|c| c.state_dir.join(DETACHED).exists())
        .map(|c| c.vault)
        .collect())
}

pub fn has_copy(data: &Path, owner: &str, vault: &str) -> Result<bool> {
    Ok(discover(data, Some(owner))?
        .iter()
        .any(|c| c.vault == vault && !c.paused))
}
