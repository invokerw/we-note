use std::path::{Path, PathBuf};
use tauri::Manager;
use wenote_sync::{storage, Api};

pub fn is_local_test(app: &tauri::AppHandle) -> bool {
    cfg!(target_os = "macos")
        && app
            .config()
            .plugins
            .0
            .get("wenote-local-test")
            .is_some_and(|v| !v.is_null() && v.as_bool() != Some(false))
}

#[tauri::command]
pub fn macos_local_test_origin(app: tauri::AppHandle) -> Result<Option<String>, String> {
    if !is_local_test(&app) {
        return Ok(None);
    }
    if app.config().identifier == "com.wenote.desktop" {
        return Err("本地测试包需要独立的应用标识".into());
    }
    let port = app.config().plugins.0["wenote-local-test"]["port"]
        .as_u64()
        .and_then(|port| u16::try_from(port).ok())
        .filter(|port| *port != 0)
        .ok_or("本地测试服务端口无效")?;
    Ok(Some(format!("http://127.0.0.1:{port}")))
}

pub fn data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(if is_local_test(app) {
        base.join("sync")
    } else {
        base
    })
}

fn local_test_location(
    data: &Path,
    owner: &str,
    selected: Option<&Path>,
) -> anyhow::Result<PathBuf> {
    anyhow::ensure!(selected.is_none(), "测试包使用独立的笔记目录");
    storage::private_location(data, owner)
}

#[tauri::command]
pub fn account_storage_available() -> bool {
    cfg!(any(target_os = "macos", target_os = "ios", windows))
}

#[tauri::command]
pub async fn choose_storage(window: tauri::WebviewWindow) -> Result<Option<PathBuf>, String> {
    #[cfg(target_os = "macos")]
    {
        let (tx, rx) = tokio::sync::oneshot::channel();
        window
            .run_on_main_thread(move || {
                let panel = objc2_app_kit::NSOpenPanel::openPanel(
                    objc2::MainThreadMarker::new().expect("main thread"),
                );
                panel.setCanChooseFiles(false);
                panel.setCanChooseDirectories(true);
                panel.setCanCreateDirectories(true);
                let path = (panel.runModal() == 1)
                    .then(|| panel.URL())
                    .flatten()
                    .and_then(|url| url.to_file_path());
                let _ = tx.send(path);
            })
            .map_err(|e| e.to_string())?;
        rx.await.map_err(|e| e.to_string())
    }
    #[cfg(windows)]
    {
        let (tx, rx) = tokio::sync::oneshot::channel();
        let parent = window.clone();
        window
            .run_on_main_thread(move || {
                let result = parent
                    .hwnd()
                    .map_err(|e| e.to_string())
                    .and_then(|hwnd| windows_folder(hwnd).map_err(|e| e.to_string()));
                let _ = tx.send(result);
            })
            .map_err(|e| e.to_string())?;
        rx.await.map_err(|e| e.to_string())?
    }
    #[cfg(target_os = "ios")]
    {
        window
            .path()
            .document_dir()
            .map(Some)
            .map_err(|e| e.to_string())
    }
    #[cfg(not(any(target_os = "macos", target_os = "ios", windows)))]
    {
        let _ = window;
        Err("当前平台未提供笔记库存储位置选择器".into())
    }
}
#[cfg(windows)]
fn windows_folder(
    parent: windows::Win32::Foundation::HWND,
) -> windows::core::Result<Option<PathBuf>> {
    use std::{ffi::OsString, os::windows::ffi::OsStringExt};
    use windows::Win32::{
        Foundation::ERROR_CANCELLED,
        System::Com::{CoCreateInstance, CoTaskMemFree, CLSCTX_INPROC_SERVER},
        UI::Shell::{
            FileOpenDialog, IFileOpenDialog, FOS_FORCEFILESYSTEM, FOS_PICKFOLDERS,
            SIGDN_FILESYSPATH,
        },
    };
    // WebView2 initializes COM on the UI thread. Keep the dialog and shell
    // item on that thread and release the shell-allocated UTF-16 path there.
    unsafe {
        let dialog: IFileOpenDialog =
            CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
        dialog.SetOptions(dialog.GetOptions()? | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM)?;
        if let Err(error) = dialog.Show(Some(parent)) {
            if error.code() == ERROR_CANCELLED.to_hresult() {
                return Ok(None);
            }
            return Err(error);
        }
        let raw = dialog.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
        let path = OsString::from_wide(raw.as_wide());
        CoTaskMemFree(Some(raw.0.cast()));
        Ok(Some(path.into()))
    }
}
#[tauri::command]
pub async fn account_location(
    app: tauri::AppHandle,
    owner: String,
    path: Option<PathBuf>,
    separate: Option<bool>,
) -> Result<PathBuf, String> {
    #[cfg(any(target_os = "macos", windows))]
    let _activity = crate::updater::activity()?;
    let data = data_dir(&app)?;
    let local_test = is_local_test(&app);
    #[cfg(target_os = "ios")]
    let documents = app.path().document_dir().map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || {
        let root = match path {
            _ if local_test => local_test_location(&data, &owner, path.as_deref()),
            Some(path) => storage::bind(&data, &owner, &path, separate.unwrap_or(false)),
            None => storage::resolve(&data, &owner),
        }?;
        #[cfg(target_os = "ios")]
        if root.starts_with(documents.canonicalize()?) {
            storage::mark_private(&data, &owner, &root)?;
        }
        Ok::<_, anyhow::Error>(root)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| format!("{e:#}"))
}

#[derive(serde::Deserialize)]
pub struct RenameVault {
    id: String,
    name: String,
}

#[tauri::command]
pub async fn account_vaults(
    origin: String,
    token: String,
    create: Option<String>,
    rename: Option<RenameVault>,
    remove: Option<String>,
    include_deleted: Option<bool>,
) -> Result<serde_json::Value, String> {
    #[cfg(any(target_os = "macos", windows))]
    let _activity = crate::updater::activity()?;
    tauri::async_runtime::spawn_blocking(move || {
        let api = Api::new(&origin, &token)?;
        if let Some(change) = rename {
            anyhow::ensure!(create.is_none() && remove.is_none(), "请选择一项笔记库操作");
            return api.rename_vault(&change.id, &change.name);
        }
        if let Some(id) = remove {
            anyhow::ensure!(create.is_none(), "请选择一项笔记库操作");
            return api.delete_vault(&id);
        }
        if let Some(name) = create {
            return api.json(
                reqwest::Method::POST,
                "/api/v1/vaults",
                Some(serde_json::json!({"name":name})),
                None,
            );
        }
        if include_deleted == Some(true) {
            return api.json(
                reqwest::Method::GET,
                "/api/v1/vaults?include_deleted=1",
                None,
                None,
            );
        }
        api.vaults()
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

#[cfg(all(test, any(windows, target_os = "ios")))]
#[test]
fn account_storage_enters_setup() {
    assert!(account_storage_available());
}

#[cfg(all(test, target_os = "macos"))]
mod local_test_tests {
    use super::*;
    use std::fs;

    #[test]
    fn local_test_roots_are_private_even_for_the_same_account() {
        let tmp = tempfile::tempdir().unwrap();
        let base = tmp.path().join("test-app");
        let data = base.join("sync");
        let release = tmp.path().join("release-notes");
        let alice = "a".repeat(64);
        let bob = "b".repeat(64);
        fs::create_dir_all(&data).unwrap();
        fs::create_dir(&release).unwrap();
        storage::bind(&tmp.path().join("release-data"), &alice, &release, false).unwrap();
        fs::write(release.join("正式.md"), "正式笔记").unwrap();
        let marker = fs::read(release.join(".wenote-storage.json")).unwrap();
        assert!(local_test_location(&data, &alice, Some(&release)).is_err());
        assert!(local_test_location(&data, "../invalid", None).is_err());
        let root = local_test_location(&data, &alice, None).unwrap();
        assert_eq!(
            root,
            base.canonicalize().unwrap().join("notebooks").join(&alice)
        );
        fs::write(root.join("测试.md"), "独立草稿").unwrap();
        assert_eq!(root, local_test_location(&data, &alice, None).unwrap());
        assert_ne!(root, local_test_location(&data, &bob, None).unwrap());
        assert_eq!(
            fs::read(release.join(".wenote-storage.json")).unwrap(),
            marker
        );
        assert_eq!(fs::read_dir(&release).unwrap().count(), 2);
        fs::rename(&root, base.join("moved-test-notes")).unwrap();
        assert!(local_test_location(&data, &alice, None).is_err());
        assert!(
            !root.exists(),
            "a missing test library must not be silently rebound"
        );
        let alias = "c".repeat(64);
        std::os::unix::fs::symlink(&release, base.join("notebooks").join(&alias)).unwrap();
        assert!(local_test_location(&data, &alias, None).is_err());
        let redirected = tmp.path().join("redirected-test-app");
        fs::create_dir(&redirected).unwrap();
        std::os::unix::fs::symlink(tmp.path().join("release-data"), redirected.join("sync"))
            .unwrap();
        assert!(local_test_location(&redirected.join("sync"), &bob, None).is_err());
        assert!(!tmp.path().join("release-data/accounts").join(bob).exists());
    }
}
