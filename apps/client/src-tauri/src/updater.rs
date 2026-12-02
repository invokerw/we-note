use semver::Version;
use serde::Serialize;
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    time::Duration,
};
use tauri::{ipc::Channel, AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_updater::{Update, UpdaterExt};
use tokio::sync::{Mutex, RwLock, RwLockReadGuard};

#[derive(Default)]
pub struct DesktopUpdater(Mutex<Option<Update>>);

// Writers already in the native worker pool finish before the installer takes over.
static NOTE_IO: RwLock<()> = RwLock::const_new(());
pub fn activity() -> Result<RwLockReadGuard<'static, ()>, String> {
    NOTE_IO
        .try_read()
        .map_err(|_| "客户端正在准备重启，请稍后重试".into())
}

fn local_window(window: &WebviewWindow) -> Result<(), String> {
    let url = window.url().map_err(|e| e.to_string())?;
    if window.label() == "main"
        && matches!(
            (url.scheme(), url.host_str()),
            ("tauri", Some("localhost")) | ("http" | "https", Some("tauri.localhost"))
        )
    {
        Ok(())
    } else {
        Err("请从 WeNote 客户端操作更新".into())
    }
}
fn eligible(current: &str, candidate: &str, floor: Option<&str>) -> bool {
    let (Ok(installed), Ok(target)) = (Version::parse(current), Version::parse(candidate)) else {
        return false;
    };
    target.pre.is_empty()
        && target.build.is_empty()
        && target > installed
        && floor.is_none_or(|v| Version::parse(v).is_ok_and(|v| target >= v))
}
fn cache(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("desktop-updater"))
}
fn write_atomic(dir: &Path, name: &str, bytes: &[u8]) -> std::io::Result<()> {
    fs::create_dir_all(dir)?;
    let mut tmp = tempfile::NamedTempFile::new_in(dir)?;
    tmp.write_all(bytes)?;
    tmp.as_file().sync_all()?;
    tmp.persist(dir.join(name))?;
    Ok(())
}
fn remove_file(path: &Path) -> Result<(), String> {
    match fs::remove_file(path) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}
#[derive(Serialize)]
pub struct Failure {
    message: String,
    invalidated: bool,
}
impl From<String> for Failure {
    fn from(message: String) -> Self {
        Self {
            message,
            invalidated: false,
        }
    }
}
impl From<&str> for Failure {
    fn from(message: &str) -> Self {
        Self::from(message.to_owned())
    }
}
fn offline(error: &tauri_plugin_updater::Error) -> bool {
    matches!(error, tauri_plugin_updater::Error::Reqwest(e) if e.is_connect() || e.is_timeout())
}
#[cfg(target_os = "macos")]
fn needs_applications_folder(executable: &Path) -> bool {
    if executable
        .components()
        .any(|part| part.as_os_str() == "AppTranslocation")
    {
        return true;
    }
    // A read-only disk image can contain an app whose Unix mode still says writable.
    executable.starts_with("/Volumes")
        && executable
            .ancestors()
            .find(|dir| dir.extension().is_some_and(|ext| ext == "app"))
            .and_then(Path::parent)
            .is_some_and(|parent| tempfile::NamedTempFile::new_in(parent).is_err())
}
fn update_error(e: &tauri_plugin_updater::Error) -> String {
    use tauri_plugin_updater::Error::*;
    match e {
        TargetNotFound(_) | TargetsNotFound(_) => "官方尚未提供本机平台的更新包".into(),
        ReleaseNotFound => "官方稳定清单暂不可用，请稍后重试".into(),
        _ => format!("检查或验证官方更新失败：{e}"),
    }
}
async fn check_release(app: &AppHandle) -> tauri_plugin_updater::Result<Option<Update>> {
    // Separate a short manifest check from a potentially long installer download.
    let client = app
        .updater_builder()
        .timeout(Duration::from_secs(12))
        .build()?;
    let mut update = client.check().await?;
    if let Some(target) = &mut update {
        target.timeout = Some(Duration::from_secs(15 * 60));
    }
    Ok(update)
}

#[derive(Serialize)]
pub struct Info {
    current: String,
    configured: bool,
    previous: Option<String>,
}
#[tauri::command]
pub fn desktop_update_info(window: WebviewWindow, app: AppHandle) -> Result<Info, String> {
    local_window(&window)?;
    let current = app.package_info().version.to_string();
    let configured = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|v| v["pubkey"].as_str())
        .is_some_and(|s| !s.is_empty());
    let path = cache(&app)?.join("pending");
    let previous = fs::read_to_string(&path).ok();
    if previous.as_deref() == Some(&current) {
        remove_file(&path)?;
    }
    Ok(Info {
        previous: previous.filter(|v| *v != current),
        current,
        configured,
    })
}
#[derive(Serialize)]
pub struct Candidate {
    version: String,
    notes: Option<String>,
    ready: bool,
}
#[tauri::command]
pub async fn desktop_update_check(
    window: WebviewWindow,
    app: AppHandle,
    state: State<'_, DesktopUpdater>,
) -> Result<Option<Candidate>, Failure> {
    local_window(&window)?;
    let mut slot = state.0.lock().await;
    let path = cache(&app)?.join("package");
    let next = match check_release(&app).await {
        Ok(update) => update,
        Err(e) => {
            let invalidated = !offline(&e);
            if invalidated {
                *slot = None;
                remove_file(&path)?;
            }
            return Err(Failure {
                message: update_error(&e),
                invalidated,
            });
        }
    };
    *slot = next.filter(|u| eligible(&u.current_version, &u.version, None));
    let Some(update) = &*slot else {
        remove_file(&path)?;
        return Ok(None);
    };
    let ready = match fs::read(&path) {
        Ok(bytes) if update.verify(&bytes).is_ok() => true,
        Ok(_) => {
            remove_file(&path)?;
            false
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => false,
        Err(e) => return Err(e.to_string().into()),
    };
    Ok(Some(Candidate {
        version: update.version.clone(),
        notes: update.body.clone(),
        ready,
    }))
}
#[derive(Clone, Serialize)]
pub struct Progress {
    received: u64,
    total: Option<u64>,
}
#[tauri::command]
pub async fn desktop_update_download(
    window: WebviewWindow,
    app: AppHandle,
    state: State<'_, DesktopUpdater>,
    version: String,
    progress: Channel<Progress>,
) -> Result<(), String> {
    local_window(&window)?;
    let slot = state.0.lock().await;
    let update = slot
        .as_ref()
        .filter(|u| u.version == version)
        .ok_or("可用版本已改变，请重新检查")?;
    let mut received = 0;
    let bytes = update
        .download(
            |chunk, total| {
                received += chunk as u64;
                let _ = progress.send(Progress { received, total });
            },
            || {},
        )
        .await
        .map_err(|e| update_error(&e))?;
    write_atomic(&cache(&app)?, "package", &bytes).map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn desktop_update_install(
    window: WebviewWindow,
    app: AppHandle,
    state: State<'_, DesktopUpdater>,
    version: String,
    minimum: Option<String>,
) -> Result<(), Failure> {
    local_window(&window)?;
    let mut slot = state.0.lock().await;
    let update = slot
        .as_ref()
        .filter(|u| {
            u.version == version && eligible(&u.current_version, &version, minimum.as_deref())
        })
        .ok_or("请重新检查满足站点要求的版本")?
        .clone();
    let directory = cache(&app)?;
    let path = directory.join("package");
    match check_release(&app).await {
        Ok(Some(live))
            if live.version == version
                && live.signature == update.signature
                && live.download_url == update.download_url =>
        {
            ()
        }
        // This handle came from an authenticated check in this process. Disk metadata is never trusted.
        Err(e) if offline(&e) => (),
        result => {
            *slot = None;
            remove_file(&path)?;
            let message = result
                .err()
                .as_ref()
                .map(update_error)
                .unwrap_or_else(|| "该更新已撤回或替换，请重新检查".into());
            return Err(Failure {
                message,
                invalidated: true,
            });
        }
    }
    #[cfg(target_os = "macos")]
    if std::env::current_exe().is_ok_and(|path| needs_applications_folder(&path)) {
        return Err("请将 WeNote 拖到「应用程序」后重新打开并更新".into());
    }
    let _exclusive = NOTE_IO.write().await;
    let bytes = fs::read(&path).map_err(|e| Failure {
        message: format!("无法读取已下载的更新，请重新检查：{e}"),
        invalidated: true,
    })?;
    if let Err(e) = update.verify(&bytes) {
        remove_file(&path)?;
        *slot = None;
        return Err(Failure {
            message: update_error(&e),
            invalidated: true,
        });
    }
    write_atomic(&directory, "pending", version.as_bytes()).map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || update.install(bytes))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| format!("安装失败：{e}"))?;
    app.restart();
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn official_candidate_must_advance_and_meet_the_selected_site_floor() {
        assert!(eligible("1.2.1", "1.10.0", Some("1.3.0")));
        assert!(!eligible("1.2.1", "1.10.0", Some("2.0.0")));
        assert!(!eligible("1.2.1", "1.2.1", None));
        assert!(!eligible("1.2.1", "1.2.0", None));
        assert!(!eligible("1.2.1", "1.3.0-rc.1", None));
    }
}
