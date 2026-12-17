use serde::{Deserialize, Serialize};

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Icon {
    #[default]
    Rainbow,
    Red,
    Orange,
    Yellow,
    Green,
    Cyan,
    Blue,
    Purple,
}

#[derive(Serialize)]
pub struct Selection {
    id: Icon,
    platform: &'static str,
    #[cfg(any(target_os = "macos", windows))]
    partial: bool,
}

#[tauri::command]
pub async fn app_icon(app: tauri::AppHandle, id: Option<Icon>) -> Result<Selection, String> {
    #[cfg(windows)]
    let update = id.is_some();
    #[cfg(target_os = "android")]
    let id = {
        use tauri::{plugin::PluginHandle, Manager, Wry};
        #[derive(Deserialize)]
        struct Reply {
            id: Icon,
        }
        let payload = match id {
            None => serde_json::json!({}),
            Some(id) => serde_json::json!({"id": id}),
        };
        app.state::<PluginHandle<Wry>>()
            .run_mobile_plugin_async::<Reply>("appIcon", payload)
            .await
            .map_err(|e| e.to_string())?
            .id
    };
    #[cfg(not(target_os = "android"))]
    let id = {
        let (send, receive) = tokio::sync::oneshot::channel();
        #[cfg(desktop)]
        let handle = app.clone();
        app.run_on_main_thread(move || {
            #[cfg(desktop)]
            let _ = send.send(desktop::select(&handle, id));
            #[cfg(target_os = "ios")]
            ios_select(id, send);
        })
        .map_err(|e| e.to_string())?;
        receive.await.map_err(|e| e.to_string())??
    };
    #[cfg(windows)]
    if update {
        // Shell links can live in redirected folders. Keep COM and disk I/O off the UI thread.
        tauri::async_runtime::spawn_blocking(move || desktop::sync_shortcuts(&app))
            .await
            .map_err(|e| e.to_string())?;
    }
    Ok(Selection {
        id,
        platform: std::env::consts::OS,
        #[cfg(any(target_os = "macos", windows))]
        partial: desktop::PARTIAL.load(std::sync::atomic::Ordering::Relaxed),
    })
}

#[cfg(target_os = "ios")]
fn ios_select(requested: Option<Icon>, send: tokio::sync::oneshot::Sender<Result<Icon, String>>) {
    use objc2::MainThreadMarker;
    use objc2_foundation::{NSError, NSString};
    use objc2_ui_kit::UIApplication;
    let app = UIApplication::sharedApplication(MainThreadMarker::new().expect("UIKit main thread"));
    let current = app
        .alternateIconName()
        .and_then(|name| serde_json::from_value(name.to_string().into()).ok())
        .unwrap_or_default();
    let Some(id) = requested.filter(|id| *id != current) else {
        let _ = send.send(Ok(current));
        return;
    };
    if !app.supportsAlternateIcons() {
        let _ = send.send(Err("系统不支持切换应用图标".into()));
        return;
    }
    // UIKit uses nil for the primary AppIcon and calls the completion on a background queue.
    let name =
        (id != Icon::Rainbow).then(|| NSString::from_str(serde_json::json!(id).as_str().unwrap()));
    let sender = std::sync::Mutex::new(Some(send));
    let completion = block2::RcBlock::new(move |error: *mut NSError| {
        if let Some(send) = sender.lock().unwrap().take() {
            let _ = send.send(if error.is_null() {
                Ok(id)
            } else {
                Err("应用图标切换失败".into())
            });
        }
    });
    app.setAlternateIconName_completionHandler(name.as_deref(), Some(&completion));
}

#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod shortcuts;
#[cfg(windows)]
pub(crate) use shortcuts::set_taskbar_id;

// One artwork table for compile-time window images and native file icons.
#[cfg(desktop)]
macro_rules! artwork {
    ($id:expr, $asset:ident) => {
        match $id {
            Icon::Rainbow => $asset!("icons/variants/mipmap-xxxhdpi/ic_note_rainbow.png"),
            Icon::Red => $asset!("icons/variants/mipmap-xxxhdpi/ic_note_red.png"),
            Icon::Orange => $asset!("icons/variants/mipmap-xxxhdpi/ic_note_orange.png"),
            Icon::Yellow => $asset!("icons/variants/mipmap-xxxhdpi/ic_note_yellow.png"),
            Icon::Green => $asset!("icons/variants/mipmap-xxxhdpi/ic_note_green.png"),
            Icon::Cyan => $asset!("icons/variants/mipmap-xxxhdpi/ic_note_cyan.png"),
            Icon::Blue => $asset!("icons/variants/mipmap-xxxhdpi/ic_note_blue.png"),
            Icon::Purple => $asset!("icons/variants/mipmap-xxxhdpi/ic_note_purple.png"),
        }
    };
}

#[cfg(any(windows, target_os = "macos"))]
impl Icon {
    fn png(self) -> &'static [u8] {
        macro_rules! png {
            ($path:literal) => {
                include_bytes!(concat!("../", $path)).as_slice()
            };
        }
        artwork!(self, png)
    }
}

#[cfg(any(windows, all(test, target_os = "macos")))]
fn shortcut_icon(
    exe: &std::path::Path,
    cache: &std::path::Path,
    id: Icon,
) -> std::io::Result<std::path::PathBuf> {
    use std::{fs, io::Write};
    if id == Icon::Rainbow {
        return Ok(exe.to_owned());
    }
    let png = id.png();
    // Single 256×256 PNG in an ICO container. Windows encodes 256 as zero.
    let mut bytes = vec![0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 32, 0];
    bytes.extend_from_slice(&(png.len() as u32).to_le_bytes());
    bytes.extend_from_slice(&22_u32.to_le_bytes());
    bytes.extend_from_slice(png);
    let path = cache.join(format!("{id:?}.ico"));
    if fs::read(&path).as_deref().ok() != Some(&bytes) {
        fs::create_dir_all(cache)?;
        let mut temp = tempfile::NamedTempFile::new_in(cache)?;
        temp.write_all(&bytes)?;
        temp.persist(&path)?;
    }
    Ok(path)
}

#[cfg(desktop)]
pub mod desktop {
    use super::Icon;
    use std::fs;
    use tauri::{AppHandle, Manager};

    #[cfg(any(target_os = "macos", windows))]
    pub(super) static PARTIAL: std::sync::atomic::AtomicBool =
        std::sync::atomic::AtomicBool::new(false);

    #[cfg(any(target_os = "macos", windows))]
    pub(super) fn retry_pending(dir: &std::path::Path, id: Icon) -> bool {
        fs::read(dir.join("app-icon.pending"))
            .ok()
            .and_then(|data| serde_json::from_slice::<Icon>(&data).ok())
            == Some(id)
    }

    #[cfg(any(target_os = "macos", windows))]
    pub(super) fn report(dir: &std::path::Path, id: Icon, result: anyhow::Result<()>) {
        PARTIAL.store(result.is_err(), std::sync::atomic::Ordering::Relaxed);
        // A failed reset must be retried, unlike a fresh install with the same default.
        let pending = dir.join("app-icon.pending");
        if let Err(err) = result {
            let _ = fs::write(pending, serde_json::json!(id).to_string());
            eprintln!("未能同步系统图标：{err:#}");
        } else if pending.exists() {
            let _ = fs::remove_file(pending);
        }
    }

    pub(super) fn decode(bytes: Option<&[u8]>) -> Icon {
        bytes
            .and_then(|data| serde_json::from_slice(data).ok())
            .unwrap_or_default()
    }

    pub fn select(app: &AppHandle, requested: Option<Icon>) -> Result<Icon, String> {
        let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
        let path = dir.join("app-icon.json");
        let current = decode(fs::read(&path).ok().as_deref());
        let Some(id) = requested else {
            return Ok(current);
        };
        if current != id {
            fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
            let temp = path.with_extension("tmp");
            fs::write(&temp, serde_json::json!(id).to_string()).map_err(|e| e.to_string())?;
            apply(app, id)?;
            if let Err(error) = fs::rename(&temp, &path) {
                let _ = apply(app, current);
                return Err(error.to_string());
            }
        }
        // Only persist a committed choice. Re-selecting it retries a previous failure.
        #[cfg(target_os = "macos")]
        report(&dir, id, super::macos::sync(id, false));
        Ok(id)
    }

    pub fn restore(app: &AppHandle) -> Result<(), String> {
        let id = select(app, None)?;
        apply(app, id)?;
        #[cfg(any(windows, target_os = "macos"))]
        {
            let dir = app.path().app_config_dir().map_err(|err| err.to_string())?;
            let retry = retry_pending(&dir, id);
            // Leave a user's custom system icon alone on fresh installs.
            if id != Icon::Rainbow || retry {
                #[cfg(target_os = "macos")]
                report(&dir, id, super::macos::sync(id, !retry));
                #[cfg(windows)]
                {
                    let handle = app.clone();
                    tauri::async_runtime::spawn_blocking(move || sync_shortcuts(&handle));
                }
            }
        }
        Ok(())
    }

    #[cfg(windows)]
    pub(super) fn sync_shortcuts(app: &AppHandle) {
        // Startup repair and a new choice may race. Read the committed value under the lock.
        static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
        let _guard = LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let Ok(dir) = app.path().app_config_dir() else {
            return;
        };
        let Some(id) = fs::read(dir.join("app-icon.json"))
            .ok()
            .and_then(|data| serde_json::from_slice(&data).ok())
        else {
            return;
        };
        report(&dir, id, super::shortcuts::sync(app, id));
    }

    #[cfg(target_os = "macos")]
    fn apply(_: &AppHandle, id: Icon) -> Result<(), String> {
        super::macos::set_dock_icon(id)
    }

    #[cfg(not(target_os = "macos"))]
    fn apply(app: &AppHandle, id: Icon) -> Result<(), String> {
        use tauri::include_image;
        app.get_webview_window("main")
            .ok_or("找不到主窗口")?
            .set_icon(artwork!(id, include_image))
            .map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_bundled_icons_can_be_selected() {
        for name in [
            "red", "orange", "yellow", "green", "cyan", "blue", "purple", "rainbow",
        ] {
            let icon: Icon = serde_json::from_value(name.into()).unwrap();
            assert_eq!(serde_json::to_value(icon).unwrap(), name);
        }
        assert!(serde_json::from_str::<Icon>(r#""../other""#).is_err());
    }

    #[cfg(desktop)]
    #[test]
    fn desktop_reopens_the_last_choice_and_falls_back_to_rainbow() {
        assert_eq!(desktop::decode(None), Icon::Rainbow);
        assert_eq!(desktop::decode(Some(b"broken")), Icon::Rainbow);
        let saved = serde_json::to_vec(&Icon::Blue).unwrap();
        assert_eq!(desktop::decode(Some(&saved)), Icon::Blue);
    }

    #[cfg(any(windows, target_os = "macos"))]
    #[test]
    fn retry_only_a_failed_system_change_even_when_resetting_to_rainbow() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path();
        assert!(!desktop::retry_pending(dir, Icon::Rainbow));
        desktop::report(dir, Icon::Yellow, Err(anyhow::anyhow!("read-only")));
        assert!(desktop::retry_pending(dir, Icon::Yellow));
        assert!(!desktop::retry_pending(dir, Icon::Rainbow));
        desktop::report(dir, Icon::Rainbow, Err(anyhow::anyhow!("read-only")));
        assert!(desktop::retry_pending(dir, Icon::Rainbow));
        desktop::report(dir, Icon::Rainbow, Ok(()));
        assert!(!desktop::retry_pending(dir, Icon::Rainbow));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn finder_icon_survives_exit_and_can_be_reset_without_editing_contents() {
        use std::fs;
        let temp = tempfile::tempdir().unwrap();
        let bundle = temp.path().join("图标测试.app");
        fs::create_dir_all(bundle.join("Contents")).unwrap();
        let icon = bundle.join("Icon\r");
        objc2::rc::autoreleasepool(|_| {
            macos::sync_bundle(&bundle, Icon::Yellow, true).unwrap();
            assert!(icon.is_file(), "a runtime Dock icon alone is lost on quit");
            let changed = icon.metadata().unwrap().modified().unwrap();
            macos::sync_bundle(&bundle, Icon::Yellow, true).unwrap();
            assert_eq!(icon.metadata().unwrap().modified().unwrap(), changed);
            macos::sync_bundle(&bundle, Icon::Blue, false).unwrap();
            macos::sync_bundle(&bundle, Icon::Rainbow, false).unwrap();
            assert!(!icon.exists());
            assert_eq!(fs::read_dir(bundle.join("Contents")).unwrap().count(), 0);
            assert!(macos::sync_bundle(temp.path(), Icon::Yellow, false).is_err());
        });
    }

    #[cfg(any(windows, target_os = "macos"))]
    #[test]
    fn shortcut_icons_use_distinct_files_repair_damage_and_reset_to_the_executable() {
        use std::fs;
        let temp = tempfile::tempdir().unwrap();
        let exe = temp.path().join("WeNote.exe");
        let cache = temp.path().join("图标");
        let path = |id| shortcut_icon(&exe, &cache, id).unwrap();
        assert_eq!(path(Icon::Rainbow), exe);
        assert!(!cache.exists());
        let mut paths = std::collections::HashSet::new();
        for id in [
            Icon::Yellow,
            Icon::Green,
            Icon::Cyan,
            Icon::Red,
            Icon::Blue,
            Icon::Orange,
            Icon::Purple,
        ] {
            let icon = path(id);
            assert!(paths.insert(icon.clone()));
            assert_eq!(icon.extension().unwrap(), "ico");
            let bytes = fs::read(&icon).unwrap();
            assert_eq!(&bytes[..8], &[0, 0, 1, 0, 1, 0, 0, 0]);
            assert_eq!(
                u32::from_le_bytes(bytes[14..18].try_into().unwrap()) as usize,
                bytes.len() - 22
            );
            assert_eq!(u32::from_le_bytes(bytes[18..22].try_into().unwrap()), 22);
            assert_eq!(&bytes[22..], id.png());
            fs::write(&icon, b"broken").unwrap();
            assert_eq!(fs::read(path(id)).unwrap(), bytes);
        }
    }
}

#[cfg(all(windows, test))]
mod windows_test;
