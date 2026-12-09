use crate::storage;
use serde_json::{json, Value};
use std::collections::BTreeSet;
use tauri::{AppHandle, Manager, WebviewWindow};
use wenote_sync::cleanup::{self, Selection};

async fn worker<T: Send + 'static>(
    task: impl FnOnce() -> anyhow::Result<T> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(task)
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| format!("{e:#}"))
}
#[tauri::command]
pub fn cleanup_platform() -> Value {
    json!({"os":std::env::consts::OS,"uninstall":installer_session()})
}
fn installer_session() -> bool {
    cfg!(windows)
        && std::env::args_os()
            .skip(1)
            .any(|a| a == "--review-uninstall")
}
#[tauri::command]
pub async fn cleanup_preview(app: AppHandle, owner: Option<String>) -> Result<Value, String> {
    let data = storage::data_dir(&app)?;
    worker(move || {
        let copies = cleanup::inventory(&data, owner.as_deref())?;
        let accounts = if owner.is_none() {
            cleanup::accounts(&data)?
        } else {
            vec![]
        };
        let stamp = cleanup::preview_stamp(&copies, &accounts)?;
        Ok(json!({"copies":copies,"accounts":accounts,"stamp":stamp}))
    })
    .await
}
#[tauri::command]
pub async fn cleanup_remove(
    app: AppHandle,
    owner: String,
    items: Vec<Selection>,
) -> Result<Value, String> {
    let data = storage::data_dir(&app)?;
    worker(move || {
        let mut removed = Vec::new();
        let mut errors = Vec::new();
        for item in items {
            match cleanup::remove_copy(&data, Some(&owner), &item.key, &item.stamp) {
                Ok(()) => removed.push(item.key),
                Err(e) => errors.push(format!("{e:#}")),
            }
        }
        Ok(json!({"removed":removed,"errors":errors}))
    })
    .await
}
#[tauri::command]
pub async fn cleanup_resume(
    app: AppHandle,
    owner: String,
    key: String,
) -> Result<std::path::PathBuf, String> {
    let data = storage::data_dir(&app)?;
    worker(move || cleanup::resume_copy(&data, Some(&owner), &key)).await
}
#[tauri::command]
pub async fn cleanup_export(
    window: WebviewWindow,
    owner: String,
    item: Selection,
    reading_grants: Option<String>,
) -> Result<Option<String>, String> {
    let app = window.app_handle();
    let data = storage::data_dir(app)?;
    #[cfg(any(target_os = "macos", windows))]
    let dest = match storage::choose_storage(window.clone()).await? {
        Some(path) => path,
        None => return Ok(None),
    };
    #[cfg(any(target_os = "ios", target_os = "android"))]
    let dest = app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("wenote-exports");
    #[cfg(not(any(target_os = "macos", windows, target_os = "ios", target_os = "android")))]
    let dest = app.path().download_dir().map_err(|e| e.to_string())?;
    let path = worker(move || {
        cleanup::export_copy(
            &data,
            Some(&owner),
            &item.key,
            &item.stamp,
            &dest,
            reading_grants,
        )
    })
    .await?;
    #[cfg(target_os = "android")]
    {
        use tauri::{plugin::PluginHandle, Wry};
        let name = path.file_name().ok_or("导出文件无效")?.to_string_lossy();
        let result: Result<Value, _> = app
            .state::<PluginHandle<Wry>>()
            .run_mobile_plugin_async("saveArchive", json!({"name":name}))
            .await;
        let _ = std::fs::remove_file(path);
        return result
            .map(|v| {
                v["saved"]
                    .as_bool()
                    .filter(|x| *x)
                    .map(|_| "已保存到所选位置".into())
            })
            .map_err(|e| e.to_string());
    }
    #[cfg(target_os = "ios")]
    {
        use objc2::MainThreadOnly;
        use objc2_foundation::{NSArray, NSURL};
        use objc2_ui_kit::{UIDocumentPickerViewController, UIViewController};
        window
            .with_webview(move |webview| {
                let mtm = objc2::MainThreadMarker::new().expect("UIKit main thread");
                if let Some(url) = NSURL::from_file_path(path) {
                    let picker = UIDocumentPickerViewController::initForExportingURLs_asCopy(
                        UIDocumentPickerViewController::alloc(mtm),
                        &NSArray::from_retained_slice(&[url]),
                        true,
                    );
                    let controller =
                        unsafe { &*webview.view_controller().cast::<UIViewController>() };
                    controller.presentViewController_animated_completion(&picker, true, None);
                }
            })
            .map_err(|e| e.to_string())?;
        return Ok(Some("请在「文件」中选择保存位置".into()));
    }
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    Ok(Some(format!("已导出到 {}", path.display())))
}
#[tauri::command]
pub async fn cleanup_reset(
    window: WebviewWindow,
    stamp: String,
    external: BTreeSet<String>,
) -> Result<(), String> {
    let app = window.app_handle().clone();
    let data = storage::data_dir(&app)?;
    #[cfg(target_os = "android")]
    let mobile_app = app.clone();
    worker(move || {
        cleanup::reset_device_with(&data, &stamp, &external, || {
            #[cfg(target_os = "android")]
            {
                use tauri::{plugin::PluginHandle, Wry};
                let _: Value = mobile_app
                    .state::<PluginHandle<Wry>>()
                    .run_mobile_plugin("clearPersonalData", json!({}))?;
            }
            Ok(())
        })
    })
    .await?;
    #[cfg(not(target_os = "android"))]
    crate::reading_store::SystemStore::new(&app)
        .clear()
        .map_err(|e| format!("清除阅读凭据失败：{e}"))?;
    if let Ok(cache) = app.path().app_cache_dir() {
        for name in ["wenote-exports", "desktop-updater"] {
            let dir = cache.join(name);
            if dir.is_dir() {
                std::fs::remove_dir_all(dir).map_err(|e| e.to_string())?;
            }
        }
    }
    window
        .clear_all_browsing_data()
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[tauri::command]
pub fn cleanup_finish_uninstall(app: AppHandle, confirmed: bool) -> Result<(), String> {
    if installer_session() {
        app.exit(if confirmed { 17 } else { 2 });
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    if confirmed {
        use objc2_foundation::{NSBundle, NSFileManager};
        let bundle = NSBundle::mainBundle();
        let url = bundle.bundleURL();
        let path = url.to_file_path().ok_or("无法定位应用")?;
        if path.extension().is_none_or(|ext| ext != "app")
            || !std::env::current_exe()
                .map_err(|e| e.to_string())?
                .starts_with(path.join("Contents/MacOS"))
            || bundle
                .bundleIdentifier()
                .as_deref()
                .map(ToString::to_string)
                .as_deref()
                != Some(app.config().identifier.as_str())
        {
            return Err("请从已安装的 WeNote 应用卸载".into());
        }
        NSFileManager::defaultManager()
            .trashItemAtURL_resultingItemURL_error(&url, None)
            .map_err(|e| format!("无法移到废纸篓：{e}"))?;
        app.exit(0);
        return Ok(());
    }
    Err("当前没有进行卸载".into())
}

#[tauri::command]
pub async fn cleanup_account(
    app: AppHandle,
    origin: String,
    email: String,
    token: Option<String>,
) -> Result<Value, String> {
    let data = storage::data_dir(&app)?;
    worker(move || {
        if let Some(token) = token {
            use anyhow::Context;
            use sha2::{Digest, Sha256};
            let api = wenote_sync::Api::new(&origin, &token)?;
            let profile = api.profile("me", None)?;
            let id = profile["id"].as_str().context("无法识别当前账号")?;
            let email = profile["email"].as_str().context("无法读取账号")?;
            let origin = reqwest::Url::parse(&origin)?.origin().ascii_serialization();
            let owner = format!("{:x}", Sha256::digest(format!("{origin}\0{id}")));
            let cloud = api.json(
                reqwest::Method::GET,
                "/api/v1/vaults?include_deleted=1",
                None,
                None,
            )?;
            let mut names = cloud["vaults"].as_array().cloned().unwrap_or_default();
            for deleted in cloud["deleted"].as_array().into_iter().flatten() {
                names.push(json!({"id":deleted,"name":""}));
            }
            cleanup::remember_account(&data, &owner, email, &origin, &json!(names))?;
            return Ok(json!({"owner":owner,"cloud":cloud}));
        }
        Ok(json!({"owner":cleanup::account_for(&data,&origin,&email)?}))
    })
    .await
}
#[tauri::command]
pub async fn cleanup_paused(app: AppHandle, owner: String) -> Result<Vec<String>, String> {
    let data = storage::data_dir(&app)?;
    worker(move || cleanup::paused_vaults(&data, &owner)).await
}

#[tauri::command]
pub async fn cleanup_has_copy(
    app: AppHandle,
    owner: String,
    vault: String,
) -> Result<bool, String> {
    let data = storage::data_dir(&app)?;
    worker(move || cleanup::has_copy(&data, &owner, &vault)).await
}
