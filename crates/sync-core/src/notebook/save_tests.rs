use super::*;
use std::{sync::mpsc, thread, time::Duration};

fn notebook(data: &Path) -> Result<Notebook> {
    let root = data.join("notes");
    let state = data.join("vault");
    fs::create_dir(&root)?;
    fs::create_dir(&state)?;
    fs::File::create(state.join("lock"))?;
    fs::write(
        state.join("state.json"),
        json!({"root":root.canonicalize()?,"vault":"vault","origin":"https://example.test",
            "device":"device","revision":1,"files":{}})
        .to_string(),
    )?;
    Notebook::open(data, "vault")
}

fn hold_sync_lock(book: &Notebook) -> Result<fs::File> {
    let lock = fs::OpenOptions::new()
        .write(true)
        .open(book.state_dir.join("lock"))?;
    lock.lock_exclusive()?;
    Ok(lock)
}

// Observe the pending save before publishing the sync result and releasing its lock.
fn during_sync(
    book: &Notebook,
    save: impl FnOnce() -> Result<String> + Send,
    finish_sync: impl FnOnce() -> Result<()>,
) -> Result<String> {
    thread::scope(|scope| {
        let lock = hold_sync_lock(book)?;
        let (started, ready) = mpsc::sync_channel(0);
        let (done, result) = mpsc::channel();
        scope.spawn(move || {
            started.send(()).unwrap();
            done.send(save()).unwrap();
        });
        ready.recv()?;
        match result.recv_timeout(Duration::from_millis(100)) {
            Err(mpsc::RecvTimeoutError::Timeout) => (),
            early => panic!("save returned while sync still held its lock: {early:?}"),
        }
        let published = finish_sync();
        drop(lock);
        published?;
        result.recv_timeout(Duration::from_secs(5))?
    })
}

#[test]
fn text_save_waits_for_sync_and_persists_once_released() -> Result<()> {
    let data = tempfile::tempdir()?;
    let book = notebook(data.path())?;
    let path = "draft.md";
    let base = book.save(path, None, "original")?;
    let hash = during_sync(
        &book,
        || book.save(path, Some(&base), "draft"),
        || {
            assert_eq!(book.read(path)?["text"], "original");
            Ok(())
        },
    )?;
    assert_eq!(hash, digest(b"draft"));
    assert_eq!(book.read(path)?["text"], "draft");
    Ok(())
}

#[test]
fn byte_save_rechecks_the_original_hash_after_sync() -> Result<()> {
    let data = tempfile::tempdir()?;
    let book = notebook(data.path())?;
    let path = "map.xmind";
    let base = book.save_bytes(path, None, b"PK\xffold")?;
    let dest = book.root.join(path);
    let error = during_sync(
        &book,
        || book.save_bytes(path, Some(&base), b"PK\xffedited"),
        || disk::atomic(&dest, b"PK\xffremote"),
    )
    .unwrap_err();
    assert!(
        error.to_string().contains("文件已被修改或移动"),
        "{error:#}"
    );
    assert_eq!(fs::read(dest)?, b"PK\xffremote");
    Ok(())
}

#[test]
fn save_honors_reading_protection_acquired_during_sync() -> Result<()> {
    let data = tempfile::tempdir()?;
    let book = notebook(data.path())?;
    let path = "private/note.md";
    let base = book.save(path, None, "original")?;
    let error = during_sync(
        &book,
        || book.save(path, Some(&base), "draft"),
        || {
            let folder = crate::reading::scope_key("private/");
            crate::reading::cache_policy(
                &book.state_dir,
                &json!({
                    "version":2,"scopes":{folder:1},"rules":[{"path":"private/","id":1}]
                }),
            )
        },
    )
    .unwrap_err();
    assert!(error.to_string().contains("阅读密码"), "{error:#}");
    assert_eq!(fs::read(book.root.join(path))?, b"original");
    Ok(())
}

#[test]
fn prolonged_sync_reports_unsaved_and_allows_retry() -> Result<()> {
    let data = tempfile::tempdir()?;
    let book = notebook(data.path())?;
    let path = "draft.md";
    let base = book.save(path, None, "original")?;
    let save = || book.save(path, Some(&base), "draft");
    let error = thread::scope(|scope| -> Result<_> {
        let lock = hold_sync_lock(&book)?;
        let (done, result) = mpsc::channel();
        scope.spawn(move || {
            let _ = done.send(save());
        });
        let reply = result.recv_timeout(Duration::from_secs(10));
        drop(lock);
        Ok(reply?.unwrap_err())
    })?;
    let message = format!("{error:#}");
    assert!(
        message.contains("正在同步") && message.contains("未保存"),
        "{message}"
    );
    assert!(!message.contains("os error"), "{message}");
    assert_eq!(book.read(path)?["text"], "original");
    assert_eq!(save()?, digest(b"draft"));
    Ok(())
}

#[test]
fn missing_lock_file_preserves_the_io_error_and_note() -> Result<()> {
    let data = tempfile::tempdir()?;
    let book = notebook(data.path())?;
    let path = "draft.md";
    let base = book.save(path, None, "original")?;
    fs::remove_file(book.state_dir.join("lock"))?;
    let error = book.save(path, Some(&base), "draft").unwrap_err();
    let io = error
        .downcast_ref::<std::io::Error>()
        .context("missing I/O cause")?;
    assert_eq!(io.kind(), std::io::ErrorKind::NotFound);
    assert!(!format!("{error:#}").contains("正在同步"));
    assert_eq!(book.read(path)?["text"], "original");
    Ok(())
}
