use super::Icon;
use anyhow::{ensure, Context};
use objc2::{rc::Retained, AnyThread, MainThreadMarker};
use objc2_app_kit::{NSApplication, NSImage, NSWorkspace, NSWorkspaceIconCreationOptions};
use objc2_foundation::{NSBundle, NSData, NSString};
use std::path::Path;

fn image(id: Icon) -> anyhow::Result<Retained<NSImage>> {
    NSImage::initWithData(NSImage::alloc(), &NSData::with_bytes(id.png())).context("图标读取失败")
}

pub(super) fn set_dock_icon(id: Icon) -> Result<(), String> {
    let marker = MainThreadMarker::new().ok_or("需要在主线程更新图标")?;
    let icon = image(id).map_err(|e| e.to_string())?;
    // The image is an immutable bundled PNG, installed on AppKit's main thread.
    unsafe { NSApplication::sharedApplication(marker).setApplicationIconImage(Some(&icon)) };
    Ok(())
}

pub(super) fn sync(id: Icon, restoring: bool) -> anyhow::Result<()> {
    let bundle = NSBundle::mainBundle().bundlePath().to_string();
    sync_bundle(Path::new(&bundle), id, restoring)
}

pub(super) fn sync_bundle(bundle: &Path, id: Icon, restoring: bool) -> anyhow::Result<()> {
    ensure!(
        bundle.extension().is_some_and(|ext| ext == "app"),
        "未从应用包启动"
    );
    // Finder puts the custom image in a resource fork next to Contents. A replaced
    // bundle loses that file, while an ordinary restart should leave it untouched.
    if restoring && bundle.join("Icon\r").is_file() {
        return Ok(());
    }
    let icon = (id != Icon::Rainbow).then(|| image(id)).transpose()?;
    let path = NSString::from_str(bundle.to_str().context("无法读取应用路径")?);
    ensure!(
        NSWorkspace::sharedWorkspace().setIcon_forFile_options(
            icon.as_deref(),
            &path,
            NSWorkspaceIconCreationOptions::empty(),
        ),
        "无法写入应用图标"
    );
    Ok(())
}
