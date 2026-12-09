use anyhow::Result;
use serde_json::json;
use std::{fs, path::Path};
use tempfile::tempdir;
use wenote_sync::{cleanup, storage};

fn managed(data: &Path, parent: &Path, owner: &str) -> Result<std::path::PathBuf> {
    fs::create_dir_all(parent)?;
    storage::bind(data, owner, parent, false)?;
    let (root, state) = storage::prepare_sync(data, owner, "https://example.test", "v1", "旧库")?;
    fs::create_dir_all(&state)?;
    fs::write(root.join("sync.md"), b"hello")?;
    fs::write(
        state.join("state.json"),
        serde_json::to_vec(
            &json!({"origin":"https://example.test","root":root,"device":"test","vault":"v1","revision":1,"files":{"one":{"path":"sync.md","version":"rev","hash":"sha256:2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"}}}),
        )?,
    )?;
    Ok(root)
}

#[test]
fn preview_rechecks_changes_and_preserves_external_files_and_other_accounts() -> Result<()> {
    let tmp = tempdir()?;
    let data = tmp.path().join("app");
    let root = managed(&data, &tmp.path().join("user-files"), "alpha")?;
    let other = managed(&data, &tmp.path().join("elsewhere"), "beta")?;
    fs::write(root.join("自己放的文件.bin"), [0, 1, 2])?;
    let item = cleanup::inventory(&data, Some("alpha"))?.remove(0);
    assert_eq!(item.name, "旧库");
    assert!(item.external);
    fs::write(root.join("sync.md"), b"local edit")?;
    assert!(cleanup::remove_copy(&data, Some("alpha"), &item.key, &item.stamp).is_err());
    let changed = cleanup::inventory(&data, Some("alpha"))?.remove(0);
    assert!(changed.risks.iter().any(|risk| risk.contains("sync.md")));
    assert!(cleanup::remove_copy(&data, Some("beta"), &changed.key, &changed.stamp).is_err());
    cleanup::remove_copy(&data, Some("alpha"), &changed.key, &changed.stamp)?;
    assert!(!root.join("sync.md").exists());
    assert!(root.join("自己放的文件.bin").exists());
    assert!(other.join("sync.md").exists());
    assert!(cleanup::inventory(&data, Some("alpha"))?[0].paused);
    assert!(storage::prepare_sync(&data, "alpha", "https://example.test", "v1", "旧库").is_err());
    cleanup::resume_copy(&data, Some("alpha"), &changed.key)?;
    let (fresh, _) = storage::prepare_sync(&data, "alpha", "https://example.test", "v1", "旧库")?;
    assert_ne!(fresh, root);
    assert!(fs::read_dir(fresh)?.next().is_none());
    Ok(())
}

#[test]
fn reset_checks_snapshot_and_removes_only_private_data_and_selected_external_notes() -> Result<()> {
    let tmp = tempdir()?;
    let base = tmp.path().canonicalize()?;
    let data = base.join("app");
    let keep = managed(&data, &base.join("keep"), "keep")?;
    let remove = managed(&data, &base.join("remove"), "remove")?;
    fs::write(remove.join("个人照片.jpg"), [0, 1, 2])?;
    let id = "phone";
    let private = data.join("notebooks").join(id);
    fs::create_dir_all(&private)?;
    fs::write(private.join("草稿.md"), b"only here")?;
    let dir = data.join(id);
    fs::create_dir_all(&dir)?;
    fs::write(
        dir.join("state.json"),
        serde_json::to_vec(
            &json!({"origin":"https://example.test","vault":id,"device":"phone","revision":1,"files":{},"root":private}),
        )?,
    )?;
    fs::write(
        dir.join("reading-policy.json"),
        br#"{"configured":false,"rules":[],"scopes":{}}"#,
    )?;
    cleanup::remember_account(
        &data,
        "phone-owner",
        "me@test.invalid",
        "https://example.test",
        &json!([{"id":id,"name":"手机笔记"}]),
    )?;
    let old = cleanup::inventory(&data, None)?;
    let selection = old
        .iter()
        .filter(|i| i.owner == "remove")
        .map(|i| i.key.clone())
        .collect();
    let stamp = cleanup::preview_stamp(&old, &cleanup::accounts(&data)?)?;
    fs::write(private.join("草稿.md"), b"new edits")?;
    assert!(cleanup::reset_device(&data, &stamp, &selection).is_err());
    assert!(remove.join("sync.md").exists());
    let latest = cleanup::inventory(&data, None)?;
    let phone = latest.iter().find(|i| i.vault == id).unwrap();
    assert!(!phone.external);
    assert_eq!(phone.name, "手机笔记");
    let archive = cleanup::export_copy(
        &data,
        Some("phone-owner"),
        &phone.key,
        &phone.stamp,
        &base.join("downloads"),
        None,
    )?;
    let mut reader = tar::Archive::new(fs::File::open(&archive)?);
    use std::io::Read;
    let mut entry = reader.entries()?.next().unwrap()?;
    let mut contents = String::new();
    entry.read_to_string(&mut contents)?;
    assert_eq!(contents, "new edits");
    let stamp = cleanup::preview_stamp(&latest, &cleanup::accounts(&data)?)?;
    cleanup::reset_device(&data, &stamp, &selection)?;
    assert!(archive.is_file());
    assert!(!private.exists());
    assert!(!remove.join("sync.md").exists());
    assert!(remove.join("个人照片.jpg").exists());
    assert!(keep.join("sync.md").exists());
    assert!(cleanup::accounts(&data)?.is_empty());
    Ok(())
}

#[cfg(unix)]
#[test]
fn cleanup_skips_links_and_refuses_a_moved_vault_or_active_sync() -> Result<()> {
    let tmp = tempdir()?;
    let data = tmp.path().join("app");
    let root = managed(&data, &tmp.path().join("user-files"), "me")?;
    let outside = tmp.path().join("outside");
    fs::write(&outside, b"untouched")?;
    std::os::unix::fs::symlink(&outside, root.join("link.md"))?;
    let item = cleanup::inventory(&data, Some("me"))?.remove(0);
    let running = cleanup::activity(&data)?;
    assert!(cleanup::remove_copy(&data, Some("me"), &item.key, &item.stamp).is_err());
    drop(running);
    fs::rename(&root, root.with_extension("moved"))?;
    assert!(cleanup::remove_copy(&data, Some("me"), &item.key, &item.stamp).is_err());
    assert_eq!(fs::read(outside)?, b"untouched");
    Ok(())
}

#[test]
fn managed_private_reset_includes_new_unsynced_notes() -> Result<()> {
    let tmp = tempdir()?;
    let data = tmp.path().join("app");
    let root = managed(&data, &tmp.path().join("documents"), "phone")?;
    storage::mark_private(&data, "phone", root.parent().unwrap())?;
    fs::write(root.join("未上传.md"), b"new note")?;
    fs::create_dir_all(root.join("私人文件夹/空目录"))?;
    let outside = tmp.path().join("outside.txt");
    fs::write(&outside, b"outside")?;
    #[cfg(unix)]
    std::os::unix::fs::symlink(&outside, root.join("我的链接"))?;
    let items = cleanup::inventory(&data, None)?;
    assert!(!items[0].external);
    assert!(items[0].risks.iter().any(|r| r.contains("未上传.md")));
    let stamp = cleanup::preview_stamp(&items, &cleanup::accounts(&data)?)?;
    cleanup::reset_device(&data, &stamp, &Default::default())?;
    assert!(!root.exists());
    assert_eq!(fs::read(outside)?, b"outside");
    Ok(())
}

#[test]
fn flat_external_resume_downloads_into_a_clean_folder_without_moving_personal_files() -> Result<()>
{
    let temp = tempdir()?;
    let base = temp.path().canonicalize()?;
    let data = base.join("app");
    let dir = data.join("oldbook");
    let root = base.join("my-folder");
    fs::create_dir_all(&root)?;
    fs::create_dir_all(&dir)?;
    fs::write(root.join("personal.txt"), b"keep")?;
    fs::write(
        dir.join("state.json"),
        serde_json::to_vec(
            &json!({"origin":"https://example.test","vault":"oldbook","device":"pc","revision":1,"files":{},"root":root}),
        )?,
    )?;
    cleanup::remember_account(
        &data,
        "me",
        "me@test.invalid",
        "https://example.test",
        &json!([{"id":"oldbook","name":"旧库"}]),
    )?;
    let item = cleanup::inventory(&data, Some("me"))?.remove(0);
    cleanup::remove_copy(&data, Some("me"), &item.key, &item.stamp)?;
    cleanup::resume_copy(&data, Some("me"), &item.key)?;
    let fresh: std::path::PathBuf = serde_json::from_slice(&fs::read(dir.join("fresh-copy"))?)?;
    assert_ne!(fresh, root);
    assert!(fs::read_dir(fresh)?.next().is_none());
    assert_eq!(fs::read(root.join("personal.txt"))?, b"keep");
    assert!(
        wenote_sync::synchronize("https://example.test", "", "oldbook", &root, &dir)
            .err()
            .unwrap()
            .to_string()
            .contains("重新下载目录")
    );
    Ok(())
}

#[test]
fn registered_private_folder_survives_an_interrupted_first_sync_in_the_cleanup_preview(
) -> Result<()> {
    let temp = tempdir()?;
    let base = temp.path().canonicalize()?;
    let data = base.join("app");
    let parent = base.join("documents");
    fs::create_dir_all(&parent)?;
    storage::bind(&data, "me", &parent, false)?;
    storage::mark_private(&data, "me", &parent)?;
    let (root, _) =
        storage::prepare_sync(&data, "me", "https://example.test", "fresh", "未完成的下载")?;
    fs::write(root.join("draft.md"), b"unfinished")?;
    let items = cleanup::inventory(&data, Some("me"))?;
    assert_eq!(items.len(), 1);
    assert!(items[0].risks.iter().any(|r| r.contains("draft.md")));
    let stamp = cleanup::preview_stamp(&items, &cleanup::accounts(&data)?)?;
    cleanup::reset_device(&data, &stamp, &Default::default())?;
    assert!(!root.join("draft.md").exists());
    Ok(())
}
