use anyhow::{ensure, Context, Result};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{BufRead, BufReader, Read, Write},
    net::{TcpListener, TcpStream},
    path::PathBuf,
    thread,
    time::{Duration, Instant},
};
use wenote_sync::{notebook::Notebook, synchronize, Report};

const PATH: &str = "draft.md";
const BASE: &str = "one\n2\n3\n4\n5\n6\nseven\n";
fn hash(bytes: &[u8]) -> String {
    format!("sha256:{:x}", Sha256::digest(bytes))
}
struct Vault {
    _temp: tempfile::TempDir,
    server: TcpListener,
    origin: String,
    root: PathBuf,
    state: PathBuf,
    book: Notebook,
}
impl Vault {
    fn new() -> Result<Self> {
        let temp = tempfile::tempdir()?;
        let server = TcpListener::bind("127.0.0.1:0")?;
        server.set_nonblocking(true)?;
        let origin = format!("http://{}", server.local_addr()?);
        let root = temp.path().join("notes");
        let state = temp.path().join("vault");
        fs::create_dir(&root)?;
        fs::create_dir(&state)?;
        fs::File::create(state.join("lock"))?;
        fs::write(root.join(PATH), BASE)?;
        fs::write(state.join("state.json"), json!({"root":root.canonicalize()?,"origin":origin,"vault":"vault","device":"d","revision":1,
            "files":{"f":{"path":PATH,"version":"v1","hash":hash(BASE.as_bytes())}}}).to_string())?;
        let book = Notebook::open(temp.path(), "vault")?;
        Ok(Self {
            _temp: temp,
            server,
            origin,
            root,
            state,
            book,
        })
    }
    fn sync(&self) -> Result<Report> {
        synchronize(&self.origin, "token", "vault", &self.root, &self.state)
    }
    fn request(&self, method: &str, suffix: &str) -> Result<(TcpStream, Value)> {
        let deadline = Instant::now() + Duration::from_secs(5);
        let mut stream = loop {
            match self.server.accept() {
                Ok((stream, _)) => break stream,
                Err(e)
                    if e.kind() == std::io::ErrorKind::WouldBlock && Instant::now() < deadline =>
                {
                    thread::sleep(Duration::from_millis(5))
                }
                Err(e) => return Err(e).with_context(|| format!("waiting for {method} {suffix}")),
            }
        };
        stream.set_nonblocking(false)?;
        stream.set_read_timeout(Some(Duration::from_secs(5)))?;
        let mut input = BufReader::new(&mut stream);
        let mut line = String::new();
        input.read_line(&mut line)?;
        ensure!(
            line.starts_with(&format!("{method} /api/v1/vaults/vault/{suffix} HTTP/")),
            "unexpected request {line}"
        );
        let mut length = 0;
        loop {
            line.clear();
            ensure!(input.read_line(&mut line)? > 0, "incomplete headers");
            if line == "\r\n" {
                break;
            }
            if let Some(n) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                length = n.trim().parse()?;
            }
        }
        let mut body = vec![0; length];
        input.read_exact(&mut body)?;
        let body = if body.is_empty() {
            Value::Null
        } else {
            serde_json::from_slice(&body)?
        };
        Ok((stream, body))
    }
    fn pull(&self, changes: &[Value]) -> Result<()> {
        let (stream, request) = self.request("POST", "sync/changes")?;
        assert_eq!(request["last_server_revision"], 1);
        reply(stream, &delta(changes))
    }
    fn upload(&self, text: &str, base: &str) -> Result<TcpStream> {
        let (stream, request) = self.request("PUT", "files/f/content")?;
        assert_eq!(request["content"], STANDARD.encode(text));
        assert_eq!(request["base_version_id"], base);
        Ok(stream)
    }
}
fn reply(mut stream: TcpStream, body: &[u8]) -> Result<()> {
    write!(
        stream,
        "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    )?;
    stream.write_all(body)?;
    Ok(())
}
fn delta(changes: &[Value]) -> Vec<u8> {
    json!({"vault_id":"vault","device_id":"d","from_revision":1,"to_revision":1+changes.len(),"has_more":false,"changes":changes}).to_string().into_bytes()
}
fn change(text: &str) -> Value {
    json!({"file_id":"f","version_id":"v2","path":PATH,"content_hash":hash(text.as_bytes()),"operation":"update_file_content","vault_revision":2})
}
fn receipt(text: &str, version: &str) -> Vec<u8> {
    json!({"file_id":"f","version_id":version,"content_hash":hash(text.as_bytes()),"path":PATH})
        .to_string()
        .into_bytes()
}

#[test]
fn saves_complete_while_pull_and_upload_are_waiting() -> Result<()> {
    let v = Vault::new()?;
    thread::scope(|s| -> Result<()> {
        let pass = s.spawn(|| v.sync());
        let (pull, _) = v.request("POST", "sync/changes")?;
        let duplicate = v.sync().err().context("a second sync started")?;
        assert!(duplicate.to_string().contains("同步任务"));
        let saved = v.book.save(PATH, Some(&hash(BASE.as_bytes())), "first")?;
        reply(pull, &delta(&[]))?;
        let upload = v.upload("first", "v1")?;
        v.book.save_bytes(PATH, Some(&saved), b"second")?;
        reply(upload, &receipt("first", "v2"))?;
        assert_eq!(pass.join().unwrap()?.uploaded, 1);
        assert_eq!(fs::read(v.root.join(PATH))?, b"second");
        let next = s.spawn(|| v.sync());
        v.pull(&[change("first")])?;
        reply(v.upload("second", "v2")?, &receipt("second", "v3"))?;
        assert_eq!(next.join().unwrap()?.uploaded, 1);
        Ok(())
    })
}

#[test]
fn download_rechecks_local_edit_and_retries_with_the_original_base() -> Result<()> {
    let v = Vault::new()?;
    let remote = BASE.replace("one", "server");
    let local = BASE.replace("seven", "local");
    let merged = remote.replace("seven", "local");
    thread::scope(|s| -> Result<()> {
        let pass = s.spawn(|| v.sync());
        v.pull(&[change(&remote)])?;
        let (download, _) = v.request("GET", "files/f/versions/v2/content")?;
        v.book.save(PATH, Some(&hash(BASE.as_bytes())), &local)?;
        reply(download, remote.as_bytes())?;
        pass.join().unwrap()?;
        assert_eq!(fs::read_to_string(v.root.join(PATH))?, local);
        let next = s.spawn(|| v.sync());
        v.pull(&[change(&remote)])?;
        reply(
            v.request("GET", "files/f/versions/v2/content")?.0,
            remote.as_bytes(),
        )?;
        reply(
            v.request("GET", "files/f/versions/v1/content")?.0,
            BASE.as_bytes(),
        )?;
        reply(v.upload(&merged, "v2")?, &receipt(&merged, "v3"))?;
        assert_eq!(next.join().unwrap()?.uploaded, 1);
        assert_eq!(fs::read_to_string(v.root.join(PATH))?, merged);
        Ok(())
    })
}

#[test]
fn remote_delete_defers_a_newer_save_without_publishing_a_spurious_copy() -> Result<()> {
    let v = Vault::new()?;
    let path = "delete.md";
    let state_path = v.state.join("state.json");
    let mut state: Value = serde_json::from_slice(&fs::read(&state_path)?)?;
    state["files"]["z"] = json!({"path":path,"version":"v1","hash":hash(BASE.as_bytes())});
    fs::write(&state_path, serde_json::to_vec(&state)?)?;
    let initial = v.book.save(path, None, "offline edit")?;
    let deleted = json!({"file_id":"z","version_id":"v3","path":path,"content_hash":"","operation":"delete_file","vault_revision":3});
    thread::scope(|s| -> Result<()> {
        let pass = s.spawn(|| v.sync());
        v.pull(&[change("remote"), deleted])?;
        let (download, _) = v.request("GET", "files/f/versions/v2/content")?;
        v.book.save(path, Some(&initial), "newer edit")?;
        reply(download, b"remote")?;
        let report = pass.join().unwrap()?;
        assert!(
            report.conflicts.is_empty(),
            "a stale scan created a conflict copy"
        );
        assert_eq!(report.revision, 1);
        assert_eq!(fs::read_to_string(v.root.join(path))?, "newer edit");
        assert!(v.book.conflicts()?.is_empty());
        Ok(())
    })
}
