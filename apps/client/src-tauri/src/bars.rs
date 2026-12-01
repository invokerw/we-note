#[cfg(target_os = "android")]
#[tauri::command]
pub async fn set_mobile_bars(
    app: tauri::AppHandle,
    dark: bool,
    background: u32,
) -> Result<(), String> {
    use tauri::{plugin::PluginHandle, Manager, Wry};
    app.state::<PluginHandle<Wry>>()
        .run_mobile_plugin_async(
            "setSystemBars",
            serde_json::json!({ "dark": dark, "background": background }),
        )
        .await
        .map_err(|e| e.to_string())
}

#[cfg(target_os = "ios")]
#[tauri::command]
pub fn set_mobile_bars(
    window: tauri::WebviewWindow,
    dark: bool,
    background: u32,
    follow_system: bool,
) -> Result<(), String> {
    use objc2_ui_kit::{UIUserInterfaceStyle, UIViewController};
    use tauri::window::Color;
    window
        .set_background_color(Some(Color(
            (background >> 16) as u8,
            (background >> 8) as u8,
            background as u8,
            255,
        )))
        .map_err(|e| e.to_string())?;
    window
        .with_webview(move |webview| {
            // Tauri supplies this controller on the UIKit main thread for the lifetime of the callback.
            let controller = unsafe { &*webview.view_controller().cast::<UIViewController>() };
            if let Some(window) = controller.view().and_then(|view| view.window()) {
                let style = if follow_system {
                    UIUserInterfaceStyle::Unspecified
                } else if dark {
                    UIUserInterfaceStyle::Dark
                } else {
                    UIUserInterfaceStyle::Light
                };
                window.setOverrideUserInterfaceStyle(style);
                controller.setNeedsStatusBarAppearanceUpdate();
            }
        })
        .map_err(|e| e.to_string())
}
