mod app_icon;
#[cfg(target_os = "macos")]
mod file_undo;
#[cfg(target_os = "macos")]
mod macos_quit;
mod bars;
#[cfg(mobile)]
mod haptics;
mod cleanup;
mod mcp;
mod model;
mod storage;
#[cfg(any(target_os = "macos", windows))]
mod updater;
mod webpage;
use sha2::{Digest, Sha256};
#[cfg(target_os = "android")]
mod mobile;
use std::path::PathBuf;
use tauri::Manager;
use wenote_sync::{synchronize, Api, Report};
#[tauri::command]
async fn client_upgrade(origin: String) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        Api::new(&origin, "")
            .and_then(|api| api.client_upgrade())
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn login(
    app: tauri::AppHandle,
    origin: String,
    email: String,
    password: String,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || -> Result<serde_json::Value, String> {
        let session = Api::login_session(&origin,&email,&password).map_err(|e|e.to_string())?;
        let token = session["access_token"].as_str().ok_or("missing token")?;
        let api = Api::new(&origin, token).map_err(|e| e.to_string())?;
        let vaults = api.vaults().map_err(|e| e.to_string())?;
        let uid = session["user"]["id"].as_str().ok_or("missing account ID")?;
        let origin = reqwest::Url::parse(&origin).map_err(|e| e.to_string())?.origin().ascii_serialization();
        let owner = format!("{:x}", Sha256::digest(format!("{origin}\0{uid}")));
        wenote_sync::cleanup::remember_account(
            &storage::data_dir(&app)?, &owner, &email, &origin, &vaults["vaults"],
        ).map_err(|e| e.to_string())?;
        Ok(serde_json::json!({"owner":owner,"token":token,"refresh":session["refresh_token"],"expires":session["expires_at"],"vaults":vaults["vaults"]}))
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn sync(
    app: tauri::AppHandle,
    origin: String,
    token: String,
    vault: String,
    root: PathBuf,
    owner: Option<String>,
    name: Option<String>,
) -> Result<Report, String> {
    #[cfg(any(target_os = "macos", windows))]
    let _activity = crate::updater::activity()?;
    if vault.is_empty()
        || !vault
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    {
        return Err("invalid vault".into());
    };
    if storage::is_local_test(&app) && owner.is_none() {
        return Err("测试笔记库需要绑定测试账号".into());
    }
    let dir = storage::data_dir(&app)?.join(&vault);
    #[cfg(target_os = "android")]
    let root = {
        if !root.as_os_str().is_empty() {
            return Err("Android 使用应用私有笔记目录".into());
        }
        let root = app
            .path()
            .app_data_dir()
            .map_err(|e| e.to_string())?
            .join("notebooks")
            .join(&vault);
        std::fs::create_dir_all(&root).map_err(|e| e.to_string())?;
        root
    };
    tauri::async_runtime::spawn_blocking(move || {
        let data = dir.parent().ok_or("缺少同步目录")?;
        let _activity = wenote_sync::cleanup::activity(data).map_err(|e| e.to_string())?;
        let (root, dir) = if let Some(owner) = owner {
            wenote_sync::storage::prepare_sync(
                data,
                &owner,
                &origin,
                &vault,
                name.as_deref().unwrap_or(&vault),
            )
            .map_err(|e| format!("{e:#}"))?
        } else {
            (root, dir)
        };
        let report =
            synchronize(&origin, &token, &vault, &root, &dir).map_err(|e| e.to_string())?;
        wenote_sync::notebook::Notebook::remember_recent(
            dir.parent().ok_or("missing data directory")?,
            &vault,
        )
        .map_err(|e| e.to_string())?;
        Ok(report)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn refresh(origin: String, token: String) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        Api::refresh(&origin, &token).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn logout(origin: String, token: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        Api::new(&origin, &token)
            .and_then(|api| api.logout())
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
mod reading_store;
#[derive(serde::Deserialize)]
#[serde(tag = "action", rename_all = "snake_case")]
enum LocalAction {
    ReadingState {
        token: String,
    },
    ReadingChange {
        token: String,
        body: serde_json::Value,
    },
    ReadingMail {
        token: String,
    },
    ReadingSync {
        token: String,
    },
    ReadingVersions {
        token: String,
        expected: std::collections::BTreeMap<String, String>,
        identities: std::collections::BTreeMap<String, String>,
    },
    ReadingBatch {
        token: String,
        operation: String,
        items: Vec<serde_json::Value>,
    },
    ReadingEntry {
        token: String,
        operation: String,
        source: String,
        destination: String,
        expected: std::collections::BTreeMap<String, String>,
        shares: Option<String>,
        confirm_exposure: Option<bool>,
    },
    Conflicts,
    ConflictPreview {
        copy: String,
    },
    ResolveConflict {
        copy: String,
        choice: String,
        remote_hash: String,
        local_hash: String,
        text: String,
    },
    CreateNoteLink {
        token: String,
        path: String,
        hash: String,
        days: u32,
        token_hash: String,
        key: String,
    },
    ListNoteLinks {
        token: String,
    },
    RevokeNoteLink {
        token: String,
        id: String,
    },
    JournalSettings {
        token: String,
        patch: Option<serde_json::Value>,
    },
    Profile {
        token: String,
        operation: String,
        body: Option<serde_json::Value>,
    },
    UploadKey {
        slot: String,
        complete: Option<String>,
    },
    Transfer {
        token: String,
        request: wenote_sync::AssetTransfer,
    },
    ImportChunk {
        token: String,
        upload: String,
        offset: u64,
        data: String,
        last: bool,
    },
    DiscardImportChunk {
        upload: String,
    },
    ImportAction {
        token: String,
        id: String,
        folder: Option<String>,
    },
    CreateExport {
        token: String,
        scope: String,
        mode: Option<String>,
    },
    Catalog {
        token: String,
        route: String,
        scope: Option<String>,
    },
    Asset {
        id: String,
        token: String,
    },
    Download {
        id: String,
        kind: String,
        token: String,
    },
    FileId {
        path: String,
    },
    ReadBytes {
        path: String,
    },
    SaveBytes {
        path: String,
        base: Option<String>,
        data: String,
    },
    ExportBytes {
        name: String,
        data: String,
    },
    List,
    Library,
    CompletedSyncs,
    McpCatalog,
    Trash,
    ReadTrash {
        item: wenote_sync::notebook::TrashedFile,
    },
    PurgeTrash {
        item: wenote_sync::notebook::TrashedFile,
    },
    EmptyTrash {
        items: Vec<wenote_sync::notebook::TrashedFile>,
    },
    RestoreFile {
        item: wenote_sync::notebook::TrashedFile,
    },
    SearchNotes {
        query: String,
        paths: Vec<String>,
    },
    ChangeEntries {
        operation: String,
        items: Vec<wenote_sync::notebook::BatchItem>,
    },
    ChangeEntry {
        operation: String,
        source: String,
        destination: String,
        expected: std::collections::BTreeMap<String, String>,
    },
    Read {
        path: String,
        #[serde(default)]
        for_index: bool,
    },
    Save {
        path: String,
        base: Option<String>,
        text: String,
    },
    StageImage {
        path: Option<String>,
        name: String,
        media: String,
        data: String,
    },
    Image {
        path: Option<String>,
        url: String,
        token: String,
    },
    Upload {
        path: String,
        name: String,
        media: String,
        data: String,
        token: String,
    },
}
#[tauri::command]
async fn notebook(
    app: tauri::AppHandle,
    vault: String,
    session_origin: Option<String>,
    reading_grants: Option<String>,
    owner: Option<String>,
    operation: LocalAction,
) -> Result<serde_json::Value, String> {
    #[cfg(any(target_os = "macos", windows))]
    let _activity = crate::updater::activity()?;
    let data = storage::data_dir(&app)?;
    let downloads = app.path().download_dir();
    tauri::async_runtime::spawn_blocking(move || {
        let _activity = wenote_sync::cleanup::activity(&data).map_err(|e| e.to_string())?;
        let book = match owner {
            Some(owner) => wenote_sync::storage::open_book(&data, &owner, &vault),
            None => wenote_sync::notebook::Notebook::open(&data, &vault),
        }
        .map_err(|e| format!("{e:#}"))?
        .using_grants(reading_grants);
        if let Some(origin) = session_origin {
            if origin != book.origin() {
                return Err("请登录此笔记目录绑定的服务".into());
            }
        }
        use base64::{engine::general_purpose::STANDARD, Engine};
        use LocalAction::*;
        match operation {
            ReadingState { token } => book.reading_state(&token),
            ReadingChange { token, body } => {
                book.reading_change(&token, body, &reading_store::SystemStore::new(&app))
            }
            ReadingMail { token } => Api::new(book.origin(), &token).and_then(|api| {
                api.json(
                    reqwest::Method::POST,
                    "/api/v1/me/reading-password/reset-mail",
                    None,
                    None,
                )
            }),
            ReadingVersions { token, expected, identities } => book
                .reading_versions(&token, &expected, &identities)
                .map(|versions| serde_json::json!(versions)),
            ReadingBatch { token, operation, items } => book.reading_batch(&token, &operation, items),
            ReadingEntry {
                token,
                operation,
                source,
                destination,
                expected,
                shares,
                confirm_exposure,
            } => book.reading_entry(
                &token,
                &operation,
                &source,
                &destination,
                &expected,
                shares.as_deref(),
                confirm_exposure.unwrap_or(false),
            ),
            ReadingSync { token } => book.sync_readable(&token).map(|_| serde_json::Value::Null),
            CreateNoteLink {
                token, path, hash, days, token_hash, key,
            } => book.create_note_link(&token, &path, &hash, days, &token_hash, &key),
            ListNoteLinks { token } => Api::new(book.origin(), &token).and_then(|api| api.note_links()),
            RevokeNoteLink { token, id } => {
                Api::new(book.origin(), &token).and_then(|api| api.revoke_note_link(&id))
            }
            JournalSettings { token, patch } => Api::new(book.origin(), &token).and_then(|api| {
                let method = if patch.is_some() { reqwest::Method::PATCH } else { reqwest::Method::GET };
                api.json(method, &format!("/api/v1/vaults/{vault}/journal-settings"), patch, None)
            }),
            Profile {
                token,
                operation,
                body,
            } => Api::new(book.origin(), &token).and_then(|api| api.profile(&operation, body)),
            UploadKey { slot, complete } => book.upload_key(&slot, complete.as_deref()),
            Transfer { token, request } => {
                Api::with_grants(book.origin(), &token, &book.server_grants())
                    .and_then(|api| api.transfer(&vault, request))
            }
            ImportChunk {
                token,
                upload,
                offset,
                data,
                last,
            } => upload
                .parse()
                .map_err(anyhow::Error::from)
                .and_then(|id| book.import_chunk(&token, id, offset, &data, last)),
            DiscardImportChunk { upload } => upload
                .parse()
                .map_err(anyhow::Error::from)
                .and_then(|id| book.discard_import_chunk(id)),
            ImportAction { token, id, folder } => book.import_action(&token, &id, folder),
            CreateExport { token, scope, mode } => {
                book.create_export(&token, &scope, mode.as_deref())
            }
            Catalog {
                token,
                route,
                scope,
            } => book.catalog(&token, &route, scope),
            Asset { id, token } => book.asset(&id, &token),
            Download { id, kind, token } => book
                .download(&downloads.map_err(|e| e.to_string())?, &token, &kind, &id)
                .map(serde_json::Value::String),
            FileId { path } => book.file_id(&path).map(|id| serde_json::json!(id)),
            ReadBytes { path } => book.read_bytes(&path),
            SaveBytes { path, base, data } => STANDARD
                .decode(data)
                .map_err(anyhow::Error::from)
                .and_then(|bytes| book.save_bytes(&path, base.as_deref(), &bytes))
                .map(serde_json::Value::String),
            ExportBytes { name, data } => {
                let dir = downloads.map_err(|e| e.to_string())?;
                STANDARD
                    .decode(data)
                    .map_err(anyhow::Error::from)
                    .and_then(|bytes| book.export_bytes(&dir, &name, &bytes))
                    .map(serde_json::Value::String)
            }
            ConflictPreview { copy } => book.conflict_preview(&copy),
            Conflicts => book.conflicts().map(|items| serde_json::json!(items)),
            ResolveConflict {
                copy,
                choice,
                remote_hash,
                local_hash,
                text,
            } => book
                .resolve_conflict(&copy, &remote_hash, &local_hash, &choice, &text)
                .map(|_| serde_json::Value::Null),
            Trash => book.trash_files().map(|items| serde_json::json!(items)),
            ReadTrash { item } => book.read_trash(&item),
            PurgeTrash { item } => book.purge_trash(&item).map(|()| serde_json::Value::Null),
            EmptyTrash { items } => book.empty_trash(&items).map(|()| serde_json::Value::Null),
            RestoreFile { item } => book.restore_file(&item).map(|()| serde_json::Value::Null),
            SearchNotes { query, paths } => book
                .search_notes(&query, &paths)
                .map(|hits| serde_json::json!(hits)),
            McpCatalog => book.mcp_catalog().map(|items| serde_json::json!(items)),
            Library => book.library().map(|v| serde_json::json!(v)),
            CompletedSyncs => Ok(serde_json::json!(book.completed_syncs_at_open)),
            ChangeEntries { operation, items } => book
                .change_entries(&operation, &items)
                .map(|results| serde_json::json!(results)),
            ChangeEntry {
                operation,
                source,
                destination,
                expected,
            } => book
                .change_entry(&operation, &source, &destination, &expected)
                .map(|_| serde_json::Value::Null),
            List => book.files().map(|v| serde_json::json!(v)),
            Read { path, for_index: true } => book.index_text(&path),
            Read { path, .. } => book.read(&path),
            Save { path, base, text } => book
                .save(&path, base.as_deref(), &text)
                .map(serde_json::Value::String),
            StageImage {
                path,
                name,
                media,
                data,
            } => book.stage_image(&name, &media, &data).and_then(|url| {
                book.remember_image_reader(&url, path.as_deref().unwrap_or(""))?;
                Ok(url.into())
            }),
            Image { path, url, token } => {
                book.image_for(path.as_deref().unwrap_or(""), &url, &token)
            }
            Upload {
                path,
                name,
                media,
                data,
                token,
            } => book
                .upload(&token, &path, &name, &media, &data)
                .map(serde_json::Value::String),
        }
        .map_err(|e| format!("{e:#}"))
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn devices(
    origin: String,
    token: String,
    remove: Option<String>,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        Api::new(&origin, &token)
            .and_then(|api| api.devices(remove.as_deref()))
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn recent_notebook(app: tauri::AppHandle) -> Result<Option<serde_json::Value>, String> {
    let data = storage::data_dir(&app)?;
    wenote_sync::notebook::Notebook::recent(&data).map_err(|e| e.to_string())
}
#[tauri::command]
fn print_note(webview: tauri::WebviewWindow) -> Result<(), String> {
    #[cfg(desktop)]
    {
        webview.print().map_err(|e| e.to_string())
    }
    #[cfg(mobile)]
    {
        let _ = webview;
        Err("请使用系统打印".into())
    }
}
#[tauri::command]
fn mcp_desktop_available() -> bool {
    !cfg!(mobile)
}

#[tauri::command]
fn is_android() -> bool {
    cfg!(target_os = "android")
}
#[tauri::command]
fn is_mobile() -> bool {
    cfg!(mobile)
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();
    #[cfg(windows)]
    app_icon::set_taskbar_id(&context.config().identifier);
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                macos_quit::finish(true);
            }
        })
        .menu(file_undo::menu)
        .on_menu_event(|app, event| {
            if event.id().as_ref() == file_undo::MENU_ID {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.eval("window.dispatchEvent(new Event('wenote-file-undo'))");
                }
            }
        });
    #[cfg(any(target_os = "macos", windows))]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updater::DesktopUpdater::default());
    #[cfg(target_os = "android")]
    let builder = builder.plugin(mobile::plugin());
    let app = builder
        .manage(mcp::Transport::default())
        .manage(model::Requests::default())
        .invoke_handler(tauri::generate_handler![
            app_icon::app_icon,
            webpage::read_webpage,
            model::model_stream,
            model::model_cancel,
            storage::account_storage_available,
            storage::macos_local_test_origin,
            storage::choose_storage,
            cleanup::cleanup_platform,
            cleanup::cleanup_account,
            cleanup::cleanup_paused,
            cleanup::cleanup_preview,
            cleanup::cleanup_has_copy,
            cleanup::cleanup_remove,
            cleanup::cleanup_resume,
            cleanup::cleanup_export,
            cleanup::cleanup_reset,
            cleanup::cleanup_finish_uninstall,
            storage::account_location,
            storage::account_vaults,
            #[cfg(any(target_os = "macos", windows))]
            updater::desktop_update_info,
            #[cfg(any(target_os = "macos", windows))]
            updater::desktop_update_check,
            #[cfg(any(target_os = "macos", windows))]
            updater::desktop_update_download,
            #[cfg(any(target_os = "macos", windows))]
            updater::desktop_update_install,
            client_upgrade,
            login,
            refresh,
            logout,
            sync,
            notebook,
            devices,
            is_android,
            is_mobile,
            #[cfg(mobile)]
            bars::set_mobile_bars,
            #[cfg(mobile)]
            haptics::light_haptic,
            mcp_desktop_available,
            print_note,
            #[cfg(target_os = "macos")]
            file_undo::set_file_undo,
            #[cfg(target_os = "macos")]
            macos_quit::cancel_app_quit,
            mcp::mcp_open,
            mcp::mcp_close,
            mcp::mcp_reply,
            recent_notebook,
            #[cfg(target_os = "android")]
            mobile::sync_android_account,
            mobile::mobile_control
        ])
        .build(context)
        .expect("start WeNote");
    #[cfg(target_os = "macos")]
    let _quit_delegate = {
        if storage::is_local_test(app.handle()) {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("WeNote Local");
            }
        }
        macos_quit::install(app.handle())
    };
    #[cfg(desktop)]
    if let Err(error) = app_icon::desktop::restore(app.handle()) {
        eprintln!("恢复应用图标失败: {error}");
    }
    app.run(|_, _| {});
}

#[cfg(not(target_os = "android"))]
mod mobile {
    #[tauri::command]
    pub fn mobile_control() -> Result<(), String> {
        Err("此操作需要 Android".into())
    }
}
