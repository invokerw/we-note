use serde_json::json;
use sha2::{Digest, Sha256};
use std::fs;
use wenote_sync::notebook::Notebook;
#[test]
fn locked_local_folder_preserves_disk_and_hides_children_from_tools() {
    let tmp = tempfile::tempdir().unwrap();
    let root = tmp.path().join("notes");
    let dir = tmp.path().join("vault");
    fs::create_dir_all(root.join("private")).unwrap();
    fs::create_dir(&dir).unwrap();
    fs::write(root.join("private/draft.md"), "local unsynced text").unwrap();
    fs::write(dir.join("state.json"),json!({"origin":"https://example.test","root":root.canonicalize().unwrap(),"vault":"vault","device":"device","revision":1,"files":{}}).to_string()).unwrap();
    let key = format!("{:x}", Sha256::digest(b"private/"));
    fs::write(dir.join("reading-policy.json"), json!({"configured":true,"version":1,"scopes":{key:1},"rules":[{"path":"private/","id":1,"open":false}]}).to_string()).unwrap();
    let book = Notebook::open(tmp.path(), "vault").unwrap();
    assert!(book.read_bytes("private/draft.md").is_err());
    assert!(book.mcp_catalog().unwrap().is_empty());
    assert!(book.save_bytes("private/new.md", None, b"new").is_err());
    assert_eq!(
        fs::read_to_string(root.join("private/draft.md")).unwrap(),
        "local unsynced text"
    );
}

#[test]
#[ignore = "requires a disposable verified account and local API"]
fn sync_defers_locked_edits_then_uploads_after_unlock() -> anyhow::Result<()> {
    use reqwest::Method;
    use wenote_sync::Api;
    let origin = std::env::var("WENOTE_TEST_ORIGIN")?;
    let token = Api::login(
        &origin,
        &std::env::var("WENOTE_TEST_EMAIL")?,
        &std::env::var("WENOTE_TEST_PASSWORD")?,
    )?;
    let api = Api::new(&origin, &token)?;
    let v = api.json(
        Method::POST,
        "/api/v1/vaults",
        Some(json!({"name":"同步授权验收"})),
        None,
    )?;
    let vault = v["id"].as_str().unwrap();
    let base = format!("/api/v1/vaults/{vault}");
    let note = api.json(
        Method::POST,
        &format!("{base}/files"),
        Some(json!({"path":"private/draft.md","content":"c2F2ZWQ="})),
        None,
    )?;
    let id = note["file_id"].as_str().unwrap();
    let tmp = tempfile::tempdir()?;
    let root = tmp.path().join("notes");
    std::fs::create_dir(&root)?;
    let state = tmp.path().join(vault);
    wenote_sync::synchronize(&origin, &token, vault, &root, &state)?;
    let route = format!("{base}/reading-password");
    let configured = api.json(Method::GET, &route, None, None)?["configured"] == true;
    let secret = std::env::var("WENOTE_TEST_READING_PASSWORD")?;
    let mut body = json!({"action":"protect","path":"private/"});
    if !configured {
        body["new_password"] = json!(secret);
    };
    api.json(Method::POST, &route, Some(body), None)?;
    std::fs::write(root.join("private/draft.md"), "local work")?;
    std::fs::write(root.join("public.md"), "visible")?;
    wenote_sync::synchronize(&origin, &token, vault, &root, &state)?;
    let book = Notebook::open(tmp.path(), vault)?;
    assert!(book.read_bytes("private/draft.md").is_err());
    assert!(book.files()?.iter().any(|p| p == "public.md"));
    let grant = api.json(
        Method::POST,
        &route,
        Some(json!({"action":"unlock","path":"private/","password":secret})),
        None,
    )?["grant"]
        .as_str()
        .unwrap()
        .to_string();
    let granted = Api::with_grants(&origin, &token, &grant)?;
    let meta = granted.json(Method::GET, &format!("{base}/files/{id}"), None, None)?;
    assert_eq!(meta["current_version_id"], note["version_id"]);
    book.using_grants(Some(grant)).sync_readable(&token)?;
    let meta = granted.json(Method::GET, &format!("{base}/files/{id}"), None, None)?;
    assert_ne!(meta["current_version_id"], note["version_id"]);
    assert_eq!(std::fs::read(root.join("private/draft.md"))?, b"local work");
    // A file selected before another device protects it keeps its identity on the offline move.
    let book = Notebook::open(tmp.path(), vault)?;
    let public_hash = book.library()?["public.md"].clone();
    let move_item = serde_json::from_value(
        json!({"key":uuid::Uuid::new_v4(),"source":"public.md","destination":"renamed.md","expected":{"public.md":public_hash}}),
    )?;
    assert!(book.change_entries("move", &[move_item])?[0]
        .error
        .is_none());
    api.json(
        Method::POST,
        &route,
        Some(json!({"action":"protect","path":"public.md"})),
        None,
    )?;
    fs::write(root.join("unrelated.md"), "ordinary")?;
    wenote_sync::synchronize(&origin, &token, vault, &root, &state)?;
    assert!(!book.library()?.contains_key("renamed.md"));
    let remote = api.json(Method::GET, &format!("{base}/files"), None, None)?;
    let remote = remote["files"].as_array().unwrap();
    assert!(remote.iter().any(|f| f["path"] == "unrelated.md"));
    assert!(!remote.iter().any(|f| f["path"] == "renamed.md"));
    let mut remove = json!({"action":"remove","path":"public.md"});
    remove["password"] = secret.into();
    api.json(Method::POST, &route, Some(remove), None)?;
    wenote_sync::synchronize(&origin, &token, vault, &root, &state)?;
    assert!(book.library()?.contains_key("renamed.md"));
    // The installation binds a protected batch to the server revisions for undo and replay.
    struct TestVerifier;
    impl wenote_sync::reading::VerifierStore for TestVerifier {
        fn get(&self, _: &str) -> anyhow::Result<Vec<u8>> {
            anyhow::bail!("online test")
        }
        fn set(&self, _: &str, _: &[u8]) -> anyhow::Result<()> {
            Ok(())
        }
    }
    let secret = std::env::var("WENOTE_TEST_READING_PASSWORD")?;
    book.reading_state(&token)?;
    let scope = book.reading_change(
        &token,
        json!({"action":"unlock","path":"private/","password":secret}),
        &TestVerifier,
    )?;
    let readable = book.using_grants(Some(scope["grant"].as_str().unwrap().into()));
    let path = "private/draft.md";
    let local =
        std::collections::BTreeMap::from([(path.to_string(), readable.library()?[path].clone())]);
    let versions = readable.reading_versions(&token, &local, &Default::default())?;
    let item = json!({"key":uuid::Uuid::new_v4(),"source":path,"destination":"review.md","expected":versions,"confirm_exposure":true});
    let moved = readable.reading_batch(&token, "move", vec![item.clone()])?;
    assert!(moved[0]["versions"]["review.md"].is_string());
    assert_eq!(readable.reading_batch(&token, "move", vec![item])?, moved);
    let undo = json!({"key":uuid::Uuid::new_v4(),"source":"review.md","destination":path,"expected":moved[0]["versions"]});
    let undone = readable.reading_batch(&token, "move", vec![undo])?;
    assert!(undone[0]["versions"][path].is_string());
    assert_eq!(fs::read(root.join(path))?, b"local work");
    Ok(())
}
