use anyhow::Result;
use reqwest::Method;
use serde_json::json;
use std::{fs, path::Path};
use uuid::Uuid;
use wenote_sync::{android_account::sync_account, cleanup, Api};

#[test]
#[ignore = "requires WENOTE_TEST_ORIGIN"]
fn syncs_every_authorized_vault_and_recovers_partial_failures() -> Result<()> {
    let origin = std::env::var("WENOTE_TEST_ORIGIN")?;
    let email = format!("{}@test.invalid", Uuid::new_v4());
    let password = "android account sync";
    Api::new(&origin, "")?.json(
        Method::POST,
        "/api/v1/auth/register",
        Some(json!({"email":email,"password":password})),
        None,
    )?;
    let token = Api::login(&origin, &email, password)?;
    let api = Api::new(&origin, &token)?;
    let create = |name: &str| -> Result<String> {
        Ok(api.json(
            Method::POST,
            "/api/v1/vaults",
            Some(json!({"name":name})),
            None,
        )?["id"]
            .as_str()
            .unwrap()
            .into())
    };
    let first = create("工作")?;
    let second = create("生活")?;
    let data = tempfile::tempdir()?;
    let download = tempfile::tempdir()?;
    let sync = |dir: &Path| sync_account(&origin, &token, dir, || true);
    assert_eq!(sync(data.path())?.reports.len(), 2);
    for id in [&first, &second] {
        fs::write(data.path().join("notebooks").join(id).join("独立.md"), id)?;
    }
    assert_eq!(
        sync(data.path())?
            .reports
            .values()
            .map(|r| r.uploaded)
            .sum::<usize>(),
        2
    );
    let renamed = api.rename_vault(&first, "  工作资料  ")?;
    assert_eq!(renamed["id"], first);
    assert_eq!(renamed["name"], "工作资料");
    let refreshed = sync(data.path())?;
    let book = refreshed.vaults.iter().find(|v| v.id == first).unwrap();
    assert_eq!(book.name, "工作资料");
    assert_eq!(refreshed.reports[&first].downloaded, 0);
    assert_eq!(refreshed.reports[&first].uploaded, 0);
    let third = create("新增")?;
    let blocked = download.path().join("notebooks").join(&second);
    fs::create_dir_all(blocked.parent().unwrap())?;
    fs::write(&blocked, "占用")?;
    let partial = sync(download.path())?;
    assert!(partial.errors.contains_key(&second));
    assert!(partial.reports.contains_key(&first) && partial.reports.contains_key(&third));
    fs::remove_file(blocked)?;
    assert_eq!(sync(download.path())?.reports.len(), 3);
    for id in [&first, &second] {
        assert_eq!(
            fs::read_to_string(download.path().join("notebooks").join(id).join("独立.md"))?,
            *id
        );
    }
    let owner = cleanup::account_for(download.path(), &origin, &email)?.unwrap();
    let copy = cleanup::inventory(download.path(), Some(&owner))?
        .into_iter()
        .find(|c| c.vault == first)
        .unwrap();
    assert_eq!(copy.name, "工作资料");
    let local_note = copy.path.join("独立.md");
    let other_note = data.path().join("notebooks").join(&first).join("独立.md");
    cleanup::remove_copy(download.path(), Some(&owner), &copy.key, &copy.stamp)?;
    assert!(!local_note.exists());
    assert_eq!(sync(download.path())?.paused, vec![first.clone()]);
    sync(data.path())?;
    assert_eq!(fs::read_to_string(&other_note)?, first);
    cleanup::resume_copy(download.path(), Some(&owner), &copy.key)?;
    sync(download.path())?;
    assert_eq!(fs::read_to_string(&local_note)?, first);
    api.delete_vault(&first)?;
    let remote = api.json(Method::GET, "/api/v1/vaults?include_deleted=1", None, None)?;
    assert_eq!(remote["deleted"], json!([first]));
    assert_eq!(fs::read_to_string(&other_note)?, first);
    let old = cleanup::inventory(download.path(), Some(&owner))?
        .into_iter()
        .find(|c| c.vault == first)
        .unwrap();
    cleanup::remove_copy(download.path(), Some(&owner), &old.key, &old.stamp)?;
    assert!(!local_note.exists());
    assert_eq!(fs::read_to_string(&other_note)?, first);
    assert!(sync_account(&origin, &token, download.path(), || false).is_err());
    Ok(())
}
