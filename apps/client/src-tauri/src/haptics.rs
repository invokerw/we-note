#[cfg(target_os = "android")]
#[tauri::command]
pub async fn light_haptic(app: tauri::AppHandle) -> Result<(), String> {
    use tauri::{plugin::PluginHandle, Manager, Wry};
    app.state::<PluginHandle<Wry>>()
        .run_mobile_plugin_async("lightHaptic", serde_json::json!({}))
        .await
        .map_err(|e| e.to_string())
}

#[cfg(target_os = "ios")]
#[tauri::command]
pub fn light_haptic(window: tauri::WebviewWindow) -> Result<(), String> {
    use objc2::{MainThreadMarker, MainThreadOnly};
    use objc2_ui_kit::{UIImpactFeedbackGenerator, UIImpactFeedbackStyle};
    window
        .run_on_main_thread(|| {
            if let Some(mtm) = MainThreadMarker::new() {
                // The view-based factory is unavailable on the minimum supported iOS 16.
                #[allow(deprecated)]
                let feedback = UIImpactFeedbackGenerator::initWithStyle(
                    UIImpactFeedbackGenerator::alloc(mtm),
                    UIImpactFeedbackStyle::Light,
                );
                feedback.impactOccurred();
            }
        })
        .map_err(|e| e.to_string())
}
