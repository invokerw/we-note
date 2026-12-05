use super::*;
use crate::Relocation;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

type Versions = BTreeMap<String, String>;
const MARKER: &str = ".wenote-folder.json";
const MARKER_BYTES: &[u8] = br#"{"wenote":"directory","version":1}"#;
#[derive(Clone, Deserialize, Serialize, PartialEq)]
pub struct BatchItem {
    pub key: String,
    pub source: String,
    pub destination: String,
    pub expected: Versions,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub identities: Versions,
}
#[derive(Clone, Deserialize, Serialize)]
pub struct BatchResult {
    pub key: String,
    pub source: String,
    pub destination: String,
    pub versions: Versions,
    #[serde(default)]
    pub completed_syncs: u64,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub identities: Versions,
    pub error: Option<String>,
}
#[derive(Serialize, Deserialize)]
struct Intent {
    operation: String,
    item: BatchItem,
    moves: Vec<Relocation>,
    #[serde(default)]
    marker_identity: Option<String>,
}
fn parent(path: &str) -> &str {
    path.trim_end_matches('/')
        .rsplit_once('/')
        .map_or("", |(p, _)| p)
}
fn moved_versions(op: &str, item: &BatchItem) -> Versions {
    match op {
        "mkdir" => BTreeMap::from([(format!("{}{MARKER}", item.source), digest(MARKER_BYTES))]),
        "delete" => BTreeMap::new(),
        _ => item
            .expected
            .iter()
            .map(|(p, h)| {
                (
                    format!("{}{}", item.destination, &p[item.source.len()..]),
                    h.clone(),
                )
            })
            .collect(),
    }
}
fn write_json(path: &Path, value: &impl Serialize) -> Result<()> {
    disk::atomic(path, &serde_json::to_vec(value)?)
}
fn mark(root: &Path, dir: &str) -> Result<()> {
    let p = disk::local_path(root, &format!("{dir}/{MARKER}"))?;
    let mut tmp = tempfile::NamedTempFile::new_in(p.parent().context("无效的目录")?)?;
    use std::io::Write;
    tmp.write_all(MARKER_BYTES)?;
    tmp.as_file().sync_all()?;
    tmp.persist_noclobber(p)?;
    Ok(())
}
fn identity(path: &Path) -> Result<String> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        let m = fs::metadata(path)?;
        Ok(format!("{}:{}:{:?}", m.dev(), m.ino(), m.created().ok()))
    }
    #[cfg(windows)]
    {
        let f = fs::File::open(path)?;
        let info = winapi_util::file::information(&f)?;
        Ok(format!(
            "{}:{}:{:?}",
            info.volume_serial_number(),
            info.file_index(),
            f.metadata()?.created().ok()
        ))
    }
}
fn stage_folder(root: &Path) -> Result<tempfile::TempDir> {
    let hidden = root.join(".wenote");
    if let Err(e) = fs::create_dir(&hidden) {
        if e.kind() != std::io::ErrorKind::AlreadyExists {
            return Err(e.into());
        }
    }
    if !fs::symlink_metadata(&hidden)?.is_dir() {
        bail!("无效的本地笔记库目录")
    }
    let temp = tempfile::tempdir_in(hidden)?;
    fs::create_dir(temp.path().join("folder"))?;
    mark(temp.path(), "folder")?;
    Ok(temp)
}
impl Notebook {
    /// Translate the selected local hashes into server revisions before the journal sends a guarded batch.
    pub fn reading_versions(
        &self,
        token: &str,
        expected: &Versions,
        identities: &Versions,
    ) -> Result<Versions> {
        self.sync_readable(token)?;
        let state: State = serde_json::from_slice(&fs::read(self.state_dir.join("state.json"))?)?;
        let local = self.library()?;
        let owners = state.local_owners();
        let mut versions = Versions::new();
        for (path, hash) in expected {
            let entry = owners
                .get(path)
                .and_then(|id| state.files.get(id))
                .filter(|entry| {
                    entry.path == *path && entry.hash == *hash && local.get(path) == Some(hash)
                })
                .context("目录内容已更改，请刷新后重试")?;
            if let Some(inode) = identities.get(path) {
                if identity(&disk::local_path(&self.root, path)?)? != *inode {
                    bail!("项目已被替换，请保留现有内容")
                }
            }
            versions.insert(path.clone(), entry.version.clone());
        }
        Ok(versions)
    }

    pub fn reading_batch(&self, token: &str, operation: &str, items: Vec<Value>) -> Result<Value> {
        let api = Api::with_grants(&self.origin, token, &self.server_grants())?;
        let response = api.json(
            reqwest::Method::POST,
            &format!("/api/v1/vaults/{}/entries", self.vault),
            Some(json!({"operation":operation,"items":items})),
            None,
        )?;
        self.sync_readable(token)?;
        Ok(response
            .get("results")
            .context("服务端未返回批量操作结果")?
            .clone())
    }

    fn finish_intent(
        root: &Path,
        state_dir: &Path,
        intent: &Intent,
        files: &mut Versions,
    ) -> Result<BatchResult> {
        let item = &intent.item;
        let op = intent.operation.as_str();
        let versions = moved_versions(op, item);
        if matches!(op, "move" | "delete") {
            for path in item.expected.keys() {
                files.remove(path);
            }
        }
        files.extend(versions.clone());
        let dir = parent(&item.source);
        if !dir.is_empty() && matches!(op, "move" | "delete") {
            let prefix = format!("{dir}/");
            if !files.keys().any(|p| p.starts_with(&prefix)) {
                mark(root, dir)?;
                files.insert(format!("{prefix}{MARKER}"), digest(MARKER_BYTES));
            }
        }
        let mut identities = Versions::new();
        for p in versions.keys() {
            if let Ok(id) = identity(&disk::local_path(root, p)?) {
                identities.insert(p.clone(), id);
            }
        }
        let state_path = state_dir.join("state.json");
        let mut state: State = serde_json::from_slice(&fs::read(&state_path)?)?;
        let receipt = BatchResult {
            completed_syncs: state.completed_syncs,
            identities,
            key: item.key.clone(),
            source: item.source.clone(),
            destination: item.destination.clone(),
            versions,
            error: None,
        };
        // Receipts and the queue survive restarts. Reapplying the same queue suffix is harmless even after a crash between writes.
        if !intent.moves.is_empty() && !state.relocations.ends_with(&intent.moves) {
            state.relocations.extend(intent.moves.clone());
            write_json(&state_path, &state)?;
        }
        write_json(
            &state_dir.join("entry-receipts").join(&item.key),
            &(op, item, &receipt),
        )?;
        fs::remove_file(state_dir.join("entry-intent.json"))?;
        Ok(receipt)
    }
    pub(crate) fn recover_batch(root: &Path, state_dir: &Path) -> Result<()> {
        let path = state_dir.join("entry-intent.json");
        let Some(bytes) = disk::current(&path)? else {
            return Ok(());
        };
        let intent: Intent = serde_json::from_slice(&bytes)?;
        let item = &intent.item;
        let mut files = disk::scan(root)?;
        let from = disk::local_path(root, item.source.trim_end_matches('/'))?;
        let applied = match intent.operation.as_str() {
            "delete" => {
                !from.try_exists()?
                    && [state_dir.join("trash"), root.join(".wenote/trash")]
                        .iter()
                        .any(|p| {
                            p.join(&item.key)
                                .join(item.source.trim_end_matches('/'))
                                .exists()
                        })
            }
            "move" => {
                !from.try_exists()?
                    && disk::local_path(root, item.destination.trim_end_matches('/'))?
                        .try_exists()?
            }
            "mkdir" => {
                intent.marker_identity.is_some()
                    && identity(&from.join(MARKER)).ok() == intent.marker_identity
            }
            _ => moved_versions(&intent.operation, item)
                .iter()
                .all(|(p, h)| files.get(p) == Some(h)),
        };
        if applied {
            Self::finish_intent(root, state_dir, &intent, &mut files)?;
        } else {
            fs::remove_file(path)?;
        }
        Ok(())
    }
    pub fn change_entries(&self, op: &str, items: &[BatchItem]) -> Result<Vec<BatchResult>> {
        if !matches!(op, "move" | "copy" | "delete" | "mkdir")
            || items.is_empty()
            || items.len() > 200
        {
            bail!("无效的批量操作")
        }
        let lock = fs::OpenOptions::new()
            .write(true)
            .open(self.state_dir.join("lock"))?;
        lock.try_lock_exclusive().context("正在同步，请稍后重试")?;
        Self::recover_batch(&self.root, &self.state_dir)?;
        let state: State = serde_json::from_slice(&fs::read(self.state_dir.join("state.json"))?)?;
        let mut owners = state.local_owners();
        let mut files = self.library()?;
        let mut results = Vec::with_capacity(items.len());
        for item in items {
            Uuid::parse_str(&item.key).context("无效的项目操作 ID")?;
            let receipt_path = self.state_dir.join("entry-receipts").join(&item.key);
            if let Some(bytes) = disk::current(&receipt_path)? {
                let (prior_op, prior, receipt): (String, BatchItem, BatchResult) =
                    serde_json::from_slice(&bytes)?;
                if prior_op != op || prior != *item {
                    bail!("项目操作 ID 已用于其他请求")
                };
                results.push(receipt);
                continue;
            }
            let changes = || -> Result<Intent> {
                disk::relative(item.source.trim_end_matches('/'))?;
                if op == "mkdir" {
                    self.check_reading(&item.source)?;
                }
                if op != "delete" {
                    let dst = if op == "mkdir" {
                        &item.source
                    } else {
                        &item.destination
                    };
                    let to = disk::local_path(&self.root, dst.trim_end_matches('/'))?;
                    if to.try_exists()?
                        || (op == "mkdir"
                            && files.keys().any(|p| {
                                let path = fold_path(p);
                                let dir = fold_path(dst);
                                path.starts_with(&dir) || path == dir.trim_end_matches('/')
                            }))
                    {
                        bail!("目标位置已存在同名项目")
                    }
                    if !to.parent().is_some_and(Path::is_dir) {
                        bail!("目标父目录已不存在")
                    }
                }
                for (p, id) in &item.identities {
                    if !item.expected.contains_key(p)
                        || identity(&disk::local_path(&self.root, p)?).ok().as_ref() != Some(id)
                    {
                        bail!("项目已被替换，请保留现有内容")
                    }
                }
                let mut moves = Vec::new();
                for (p, h) in &item.expected {
                    if (p != &item.source
                        && !(item.source.ends_with('/') && p.starts_with(&item.source)))
                        || files.get(p) != Some(h)
                    {
                        bail!("目录内容已更改，请刷新后重试")
                    }
                    if let Some(id) = owners.get(p).filter(|_| matches!(op, "move" | "delete")) {
                        moves.push(Relocation {
                            id: id.clone(),
                            source: p.clone(),
                            destination: if op == "delete" {
                                String::new()
                            } else {
                                format!("{}{}", item.destination, &p[item.source.len()..])
                            },
                        });
                    }
                }
                if op == "mkdir" && (!item.source.ends_with('/') || !item.expected.is_empty()) {
                    bail!("无效的新文件夹")
                }
                Ok(Intent {
                    operation: op.into(),
                    item: item.clone(),
                    moves,
                    marker_identity: None,
                })
            };
            let applied = changes().and_then(|mut intent| {
                let path = self.state_dir.join("entry-intent.json");
                let stage = if op == "mkdir" {
                    Some(stage_folder(&self.root)?)
                } else {
                    None
                };
                if let Some(dir) = &stage {
                    intent.marker_identity =
                        Some(identity(&dir.path().join("folder").join(MARKER))?);
                }
                write_json(&path, &intent)?;
                if let Some(dir) = stage {
                    let to = disk::local_path(&self.root, item.source.trim_end_matches('/'))?;
                    if let Err(e) = disk::rename_free(&dir.path().join("folder"), &to) {
                        fs::remove_file(path)?;
                        return Err(e.into());
                    }
                } else if let Err(e) = self.change_locked(
                    op,
                    &item.source,
                    &item.destination,
                    &item.expected,
                    &files,
                    &item.key,
                ) {
                    fs::remove_file(path)?;
                    return Err(e);
                }
                Ok(intent)
            });
            match applied {
                Ok(intent) => {
                    let result =
                        Self::finish_intent(&self.root, &self.state_dir, &intent, &mut files)?;
                    for step in intent.moves {
                        owners.remove(&step.source);
                        if !step.destination.is_empty() {
                            owners.insert(step.destination, step.id);
                        }
                    }
                    results.push(result);
                }
                Err(e) => {
                    if self.state_dir.join("entry-intent.json").exists() {
                        return Err(e);
                    };
                    results.push(BatchResult {
                        key: item.key.clone(),
                        source: item.source.clone(),
                        destination: item.destination.clone(),
                        versions: Versions::new(),
                        completed_syncs: state.completed_syncs,
                        identities: Versions::new(),
                        error: Some(e.to_string()),
                    });
                }
            }
        }
        Ok(results)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mkdir_checks_the_parent_reading_rule() -> Result<()> {
        let temp = tempfile::tempdir()?;
        let state_dir = temp.path().join("v");
        let root = temp.path().join("notes");
        fs::create_dir_all(root.join("private"))?;
        fs::create_dir(&state_dir)?;
        fs::File::create(state_dir.join("lock"))?;
        write_json(
            &state_dir.join("state.json"),
            &json!({"origin":"http://test","vault":"v","root":root.canonicalize()?,"device":"d","revision":0,"files":{}}),
        )?;
        let mut policy = json!({"version": 1, "rules":[{"path":"private/","id":1}], "scopes":{}});
        policy["scopes"][crate::reading::scope_key("private/")] = 1.into();
        crate::reading::cache_policy(&state_dir, &policy)?;
        let item = serde_json::from_value(
            json!({"key":Uuid::new_v4(),"source":"private/new/","destination":"private/new/","expected":{}}),
        )?;
        let book = Notebook::open(temp.path(), "v")?;
        assert!(book.change_entries("mkdir", &[item])?[0].error.is_some());
        assert!(!root.join("private/new").exists());
        Ok(())
    }

    #[test]
    fn interrupted_move_replays_once_and_undo_checks_disk_identity() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let state_dir = dir.path().join("v");
        let root = dir.path().join("notes");
        fs::create_dir_all(root.join("old"))?;
        fs::create_dir_all(root.join("out"))?;
        fs::create_dir(&state_dir)?;
        fs::File::create(state_dir.join("lock"))?;
        let root = root.canonicalize()?;
        write_json(
            &state_dir.join("state.json"),
            &json!({"origin":"http://test","vault":"v","root":root,"device":"d","revision":1,"files":{"file_1":{"path":"old/a.md","hash":digest(b"same"),"version":"v1"}}}),
        )?;
        fs::write(root.join("old/a.md"), b"same")?;
        let item: BatchItem = serde_json::from_value(
            json!({"key":Uuid::new_v4(),"source":"old/a.md","destination":"out/a.md","expected":{"old/a.md":digest(b"same")}}),
        )?;
        write_json(
            &state_dir.join("entry-intent.json"),
            &Intent {
                operation: "move".into(),
                item: item.clone(),
                moves: vec![Relocation {
                    id: "file_1".into(),
                    source: item.source.clone(),
                    destination: item.destination.clone(),
                }],
                marker_identity: None,
            },
        )?;
        fs::rename(root.join(&item.source), root.join(&item.destination))?;
        let book = Notebook::open(dir.path(), "v")?;
        let receipt = book
            .change_entries("move", std::slice::from_ref(&item))?
            .remove(0);
        assert!(receipt.error.is_none());
        assert_eq!(book.file_id("out/a.md")?.as_deref(), Some("file_1"));
        assert_eq!(fs::read(root.join("old").join(MARKER))?, MARKER_BYTES);
        let replacement = root.join("replacement.md");
        fs::write(&replacement, b"same")?;
        fs::rename(&replacement, root.join("out/a.md"))?;
        let undo = BatchItem {
            key: Uuid::new_v4().to_string(),
            source: item.destination,
            destination: item.source,
            expected: receipt.versions,
            identities: receipt.identities,
        };
        assert!(book.change_entries("move", &[undo])?[0].error.is_some());
        assert_eq!(fs::read(root.join("out/a.md"))?, b"same");
        Ok(())
    }
}
