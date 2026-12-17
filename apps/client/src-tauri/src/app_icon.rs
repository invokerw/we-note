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
}

#[tauri::command]
pub async fn app_icon(app: tauri::AppHandle, id: Option<Icon>) -> Result<Selection, String> {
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
    Ok(Selection {
        id,
        platform: std::env::consts::OS,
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

#[cfg(desktop)]
pub mod desktop {
    use super::Icon;
    use std::fs;
    use tauri::{AppHandle, Manager};

    pub(super) fn decode(bytes: Option<&[u8]>) -> Icon {
        bytes
            .and_then(|data| serde_json::from_slice(data).ok())
            .unwrap_or_default()
    }

    pub fn select(app: &AppHandle, requested: Option<Icon>) -> Result<Icon, String> {
        let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
        let path = dir.join("app-icon.json");
        let current = decode(fs::read(&path).ok().as_deref());
        let Some(id) = requested.filter(|id| *id != current) else {
            return Ok(current);
        };
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let temp = path.with_extension("tmp");
        fs::write(&temp, serde_json::json!(id).to_string()).map_err(|e| e.to_string())?;
        apply(app, id)?;
        if let Err(error) = fs::rename(&temp, &path) {
            let _ = apply(app, current);
            return Err(error.to_string());
        }
        Ok(id)
    }

    pub fn restore(app: &AppHandle) -> Result<(), String> {
        apply(app, select(app, None)?)
    }

    fn apply(app: &AppHandle, id: Icon) -> Result<(), String> {
        #[cfg(target_os = "macos")]
        macro_rules! asset {
            ($path:literal) => {
                include_bytes!(concat!("../", $path)).as_slice()
            };
        }
        #[cfg(not(target_os = "macos"))]
        macro_rules! asset {
            ($path:literal) => {
                tauri::include_image!($path)
            };
        }
        let image = match id {
            Icon::Rainbow => asset!("icons/variants/mipmap-xxxhdpi/ic_note_rainbow.png"),
            Icon::Red => asset!("icons/variants/mipmap-xxxhdpi/ic_note_red.png"),
            Icon::Orange => asset!("icons/variants/mipmap-xxxhdpi/ic_note_orange.png"),
            Icon::Yellow => asset!("icons/variants/mipmap-xxxhdpi/ic_note_yellow.png"),
            Icon::Green => asset!("icons/variants/mipmap-xxxhdpi/ic_note_green.png"),
            Icon::Cyan => asset!("icons/variants/mipmap-xxxhdpi/ic_note_cyan.png"),
            Icon::Blue => asset!("icons/variants/mipmap-xxxhdpi/ic_note_blue.png"),
            Icon::Purple => asset!("icons/variants/mipmap-xxxhdpi/ic_note_purple.png"),
        };
        #[cfg(target_os = "macos")]
        {
            use objc2::{AnyThread, MainThreadMarker};
            use objc2_app_kit::{NSApplication, NSImage};
            use objc2_foundation::NSData;
            let _ = app;
            let marker = MainThreadMarker::new().ok_or("需要在主线程更新图标")?;
            let icon = NSImage::initWithData(NSImage::alloc(), &NSData::with_bytes(image))
                .ok_or("图标读取失败")?;
            // The image is an immutable bundled PNG, installed on AppKit's main thread.
            unsafe {
                NSApplication::sharedApplication(marker).setApplicationIconImage(Some(&icon))
            };
            Ok(())
        }
        #[cfg(not(target_os = "macos"))]
        app.get_webview_window("main")
            .ok_or("找不到主窗口")?
            .set_icon(image)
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
}
