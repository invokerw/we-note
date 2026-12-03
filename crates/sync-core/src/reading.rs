use crate::{api::HttpError, digest, disk, notebook::Notebook, Api};
use anyhow::{bail, Context, Result};
use reqwest::Method;
use ring::{
    pbkdf2,
    rand::{SecureRandom, SystemRandom},
};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    num::NonZeroU32,
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::{Duration, Instant},
};
use unicode_normalization::UnicodeNormalization;

pub(crate) fn scope_key(path: &str) -> String {
    digest(path.nfc().collect::<String>().to_lowercase().as_bytes())[7..].to_owned()
}
pub fn contains(parent: &str, path: &str) -> bool {
    parent == path || parent.ends_with('/') && path.starts_with(parent)
}
fn prefixes(path: &str) -> impl Iterator<Item = &str> {
    path.match_indices('/')
        .map(|(i, _)| &path[..=i])
        .chain(std::iter::once(path))
        .filter(|s| !s.is_empty())
}
pub(crate) fn scopes<'a>(policy: &'a Value, path: &'a str) -> impl Iterator<Item = (&'a str, i64)> {
    prefixes(path).filter_map(move |p| policy["scopes"][&scope_key(p)].as_i64().map(|id| (p, id)))
}
struct Grant {
    dir: PathBuf,
    version: i64,
    id: i64,
    issued: Instant,
}
static GRANTS: OnceLock<Mutex<HashMap<String, Grant>>> = OnceLock::new();
fn grants() -> std::sync::MutexGuard<'static, HashMap<String, Grant>> {
    GRANTS
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|p| p.into_inner())
}
fn blank() -> Value {
    json!({"configured":false,"verified":false,"owner":false,"version":0,"email":"","rules":[],"scopes":{}})
}
static EPOCH_LOCK: Mutex<()> = Mutex::new(());
fn epoch_marker(dir: &Path, p: &Value) -> Option<PathBuf> {
    Some(
        dir.parent()?
            .join("reading-epochs")
            .join(digest(p["account"].as_str()?.as_bytes())[7..].to_owned()),
    )
}
fn epoch(path: &Path) -> Result<i64> {
    Ok(disk::current(path)?
        .map(|bytes| serde_json::from_slice(&bytes))
        .transpose()?
        .unwrap_or(0))
}
pub(crate) fn cache_policy(dir: &Path, policy: &Value) -> Result<()> {
    if !policy["rules"].is_array() || !policy["version"].is_number() {
        bail!("服务端返回的阅读保护状态无效")
    }
    if let Some(marker) = epoch_marker(dir, policy) {
        let _guard = EPOCH_LOCK.lock().unwrap_or_else(|p| p.into_inner());
        let new = policy["version"].as_i64().unwrap_or(0);
        if new > epoch(&marker)? {
            disk::atomic(&marker, new.to_string().as_bytes())?;
        }
    }
    let mut copy = policy.clone();
    for rule in copy["rules"].as_array_mut().unwrap() {
        rule["open"] = false.into();
    }
    let bytes = serde_json::to_vec(&copy)?;
    let path = dir.join("reading-policy.json");
    if disk::current(&path)?.as_deref() != Some(bytes.as_slice()) {
        disk::atomic(&path, &bytes)?;
    }
    Ok(())
}
/// The credential store is owned by the platform. Only a salted password verifier crosses this boundary.
pub trait VerifierStore {
    fn get(&self, key: &str) -> Result<Vec<u8>>;
    fn set(&self, key: &str, value: &[u8]) -> Result<()>;
}
fn verify_key(origin: &str, p: &Value) -> Result<String> {
    Ok(digest(&serde_json::to_vec(&(
        origin,
        p["account"].as_str().context("请联网解锁")?,
        p["version"].as_i64().context("请联网解锁")?,
    ))?)[7..]
        .into())
}
fn rounds() -> NonZeroU32 {
    NonZeroU32::new(600_000).unwrap()
}
fn remember(store: &dyn VerifierStore, key: &str, password: &str) -> Result<()> {
    let mut v = [0u8; 48];
    let (salt, hash) = v.split_at_mut(16);
    SystemRandom::new()
        .fill(salt)
        .map_err(|_| anyhow::anyhow!("系统随机数不可用"))?;
    pbkdf2::derive(
        pbkdf2::PBKDF2_HMAC_SHA256,
        rounds(),
        salt,
        password.as_bytes(),
        hash,
    );
    store.set(key, &v)
}
impl Notebook {
    pub fn using_grants(mut self, tokens: Option<String>) -> Self {
        self.grants = tokens.unwrap_or_default();
        self
    }
    pub fn server_grants(&self) -> String {
        self.grants
            .split(',')
            .filter(|t| t.starts_with("read_"))
            .collect::<Vec<_>>()
            .join(",")
    }
    pub(crate) fn local_policy(&self) -> Result<Value> {
        let mut p = match disk::current(&self.state_dir.join("reading-policy.json"))? {
            Some(bytes) => serde_json::from_slice(&bytes)?,
            None => blank(),
        };
        if let Some(bytes) = disk::current(&self.state_dir.join("reading-deferred.json"))? {
            p["deferred"] = serde_json::from_slice(&bytes)?;
        }
        if let Some(marker) = epoch_marker(&self.state_dir, &p) {
            p["stale"] = json!(p["version"].as_i64().unwrap_or(0) < epoch(&marker)?);
        }
        Ok(p)
    }
    fn is_open(&self, version: i64, id: i64) -> bool {
        let map = grants();
        self.grants
            .split(',')
            .filter_map(|key| map.get(key))
            .any(|g| {
                g.dir == self.state_dir
                    && g.version == version
                    && g.id == id
                    && g.issued.elapsed() < Duration::from_secs(86400)
            })
    }
    pub(crate) fn blocker(&self, p: &Value, path: &str) -> Option<String> {
        if p["deferred"].get(&scope_key(path)).is_some() {
            return Some(path.into());
        }
        let version = p["version"].as_i64().unwrap_or(0);
        scopes(p, path)
            .find(|(_, id)| p["stale"] == true || !self.is_open(version, *id))
            .map(|(name, _)| name.to_owned())
    }
    pub fn check_reading(&self, path: &str) -> Result<()> {
        if self.blocker(&self.local_policy()?, path).is_some() {
            bail!("请输入阅读密码解锁")
        }
        Ok(())
    }
    fn project(&self, mut p: Value) -> Result<Value> {
        let version = p["version"].as_i64().unwrap_or(0);
        let mut names = std::collections::BTreeSet::new();
        if let Some(rows) = p["rules"].as_array() {
            for row in rows {
                if let Some(s) = row["path"].as_str() {
                    names.insert(s.to_owned());
                }
            }
        }
        if p["scopes"].as_object().is_some_and(|s| !s.is_empty()) {
            for entry in walkdir::WalkDir::new(&self.root)
                .follow_links(false)
                .into_iter()
                .filter_entry(|e| e.file_name() != ".git" && e.file_name() != ".wenote")
            {
                let entry = entry?;
                let path = entry
                    .path()
                    .strip_prefix(&self.root)?
                    .to_string_lossy()
                    .replace(std::path::MAIN_SEPARATOR, "/");
                for (name, _) in scopes(&p, &path) {
                    names.insert(name.to_owned());
                }
            }
        }
        let rules: Vec<_> = names
            .iter()
            .filter_map(|s| {
                let id = p["scopes"][&scope_key(s)].as_i64()?;
                if self.blocker(&p, s).is_some_and(|ancestor| ancestor != *s) {
                    return None;
                }
                Some(json!({"path":s,"id":id,"open":self.is_open(version,id)}))
            })
            .collect();
        p["rules"] = json!(rules);
        Ok(p)
    }
    pub fn reading_state(&self, token: &str) -> Result<Value> {
        let path = self.state_dir.join("reading-policy.json");
        if !token.is_empty() {
            let result = Api::with_grants(&self.origin, token, &self.server_grants())?.json(
                Method::GET,
                &format!("/api/v1/vaults/{}/reading-password", self.vault),
                None,
                None,
            );
            match result {
                Ok(p) => {
                    cache_policy(&self.state_dir, &p)?; // A reconnect requires fresh server grants.
                    let mut map = grants();
                    map.retain(|k, g| {
                        g.dir != self.state_dir
                            || (!k.starts_with("offline_")
                                && g.version == p["version"].as_i64().unwrap_or(0)
                                && (!self.grants.split(',').any(|t| t == k)
                                    || p["rules"].as_array().into_iter().flatten().any(|r| {
                                        r["id"].as_i64() == Some(g.id) && r["open"] == true
                                    })))
                    });
                    drop(map);
                    return Ok(p);
                }
                Err(e)
                    if e.downcast_ref::<HttpError>()
                        .is_some_and(|e| e.status == 404)
                        && (!path.exists() || self.local_policy()?["legacy"] == true) =>
                {
                    let mut p = blank();
                    p["legacy"] = true.into();
                    cache_policy(&self.state_dir, &p)?;
                    return Ok(p);
                }
                Err(e) if e.downcast_ref::<reqwest::Error>().is_none() => return Err(e),
                Err(_) => {}
            }
        }
        if !path.exists() {
            bail!("请联网获取阅读保护状态")
        };
        self.project(self.local_policy()?)
    }
    pub fn reading_change(
        &self,
        token: &str,
        body: Value,
        store: &dyn VerifierStore,
    ) -> Result<Value> {
        let action = body["action"].as_str().context("缺少阅读操作")?;
        let path = body["path"].as_str().unwrap_or("");
        let password = body["password"].as_str().unwrap_or("");
        let p = self.local_policy()?;
        let version = p["version"].as_i64().unwrap_or(0);
        let id = p["scopes"][&scope_key(path)].as_i64();
        let api = || Api::with_grants(&self.origin, token, &self.server_grants());
        let result = if !token.is_empty() {
            Some(api()?.json(
                Method::POST,
                &format!("/api/v1/vaults/{}/reading-password", self.vault),
                Some(body.clone()),
                None,
            ))
        } else {
            None
        };
        let mut result = match result {
            Some(Ok(res)) => res,
            Some(Err(e)) if e.downcast_ref::<reqwest::Error>().is_none() => return Err(e),
            _ => {
                if p["stale"] == true {
                    bail!("阅读密码已重置，请联网解锁")
                }
                if action != "unlock" {
                    bail!("此操作需要联网")
                };
                let key = verify_key(&self.origin, &p)?;
                let verifier = store.get(&key).context("请联网解锁")?;
                if verifier.len() != 48 {
                    bail!("请联网解锁")
                };
                if pbkdf2::verify(
                    pbkdf2::PBKDF2_HMAC_SHA256,
                    rounds(),
                    &verifier[..16],
                    password.as_bytes(),
                    &verifier[16..],
                )
                .is_err()
                {
                    bail!("阅读密码不正确，请重试")
                }
                if self.blocker(&p, path).is_some_and(|b| b != path) {
                    bail!("请先解锁上级文件夹")
                };
                json!({"grant":format!("offline_{}",uuid::Uuid::new_v4())})
            }
        };
        if action == "unlock" {
            let id = id.context("保护状态已改变，请刷新后重试")?;
            let grant = result["grant"].as_str().context("缺少解锁凭证")?.to_owned();
            if grant.starts_with("read_") && result["version"].as_i64() == Some(version) {
                if let Ok(key) = verify_key(&self.origin, &p) {
                    let _ = remember(store, &key, password);
                }
            }
            let mut map = grants();
            map.retain(|_, g| g.issued.elapsed() < Duration::from_secs(86400));
            map.insert(
                grant,
                Grant {
                    dir: self.state_dir.clone(),
                    version,
                    id,
                    issued: Instant::now(),
                },
            );
        } else if action == "protect" || action == "remove" {
            self.reading_state(token)?;
            result["updated"] = true.into();
        }
        Ok(result)
    }
    pub fn sync_readable(&self, token: &str) -> Result<()> {
        crate::synchronize_granted(
            &self.origin,
            token,
            &self.vault,
            &self.root,
            &self.state_dir,
            &self.server_grants(),
            || true,
        )
        .map(|_| ())
    }
}

impl Notebook {
    pub fn reading_entry(
        &self,
        token: &str,
        op: &str,
        source: &str,
        destination: &str,
        expected: &std::collections::BTreeMap<String, String>,
        shares: Option<&str>,
        expose: bool,
    ) -> Result<Value> {
        self.check_reading(source)?;
        self.check_reading(destination)?;
        let local = self.library()?;
        if expected.iter().any(|(p, hash)| local.get(p) != Some(hash)) {
            bail!("目录内容已更改，请刷新后重试")
        }
        self.sync_readable(token)?;
        let api = Api::with_grants(&self.origin, token, &self.server_grants())?;
        let base = format!("/api/v1/vaults/{}", self.vault);
        let files = api.json(Method::GET, &format!("{base}/files"), None, None)?;
        let mut versions = serde_json::Map::new();
        for file in files["files"].as_array().context("缺少文件清单")? {
            let path = file["path"].as_str().context("文件名无效")?;
            if contains(source, path) {
                versions.insert(path.into(), file["current_version_id"].clone());
            }
        }
        let result=api.json(Method::POST,&format!("{base}/entry"),Some(json!({"operation":op,"source":source,"destination":destination,"expected":versions,"shares":shares.unwrap_or(""),"confirm_exposure":expose})),Some(&uuid::Uuid::new_v4().to_string()))?;
        self.sync_readable(token)?;
        Ok(result)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[derive(Default)]
    struct Memory(Mutex<HashMap<String, Vec<u8>>>);
    impl VerifierStore for Memory {
        fn get(&self, key: &str) -> Result<Vec<u8>> {
            self.0.lock().unwrap().get(key).cloned().context("missing")
        }
        fn set(&self, key: &str, v: &[u8]) -> Result<()> {
            self.0.lock().unwrap().insert(key.to_owned(), v.to_vec());
            Ok(())
        }
    }
    #[test]
    fn offline_grant_is_scoped_to_a_verified_password_version() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().join("notes");
        std::fs::create_dir(&root).unwrap();
        let dir = temp.path().join("vault");
        std::fs::create_dir(&dir).unwrap();
        std::fs::write(dir.join("state.json"),json!({"origin":"https://example.test","vault":"vault","root":root.canonicalize().unwrap(),"device":"a","revision":0,"files":{}}).to_string()).unwrap();
        let book = Notebook::open(temp.path(), "vault").unwrap();
        let name = "work.md";
        let mut policy =
            json!({"account":"u","version":2,"rules":[{"path":name,"id":7}],"scopes":{}});
        policy["scopes"][&digest(name.as_bytes())[7..]] = 7.into();
        cache_policy(&dir, &policy).unwrap();
        let store = Memory::default();
        let input = json!({"action":"unlock","path":name,"password":"offline password"});
        assert!(book.reading_change("", input.clone(), &store).is_err());
        remember(
            &store,
            &verify_key(book.origin(), &policy).unwrap(),
            "offline password",
        )
        .unwrap();
        let result = book.reading_change("", input.clone(), &store).unwrap();
        let open = book.using_grants(Some(result["grant"].as_str().unwrap().into()));
        assert!(open.check_reading(name).is_ok());
        assert!(Notebook::open(temp.path(), "vault")
            .unwrap()
            .check_reading(name)
            .is_err());
        policy["version"] = 3.into();
        cache_policy(&dir, &policy).unwrap();
        assert!(open.check_reading(name).is_err());
        assert!(open.reading_change("", input, &store).is_err());
    }
}
