use super::Icon;
use anyhow::{ensure, Context};
use objc2::{rc::Retained, AnyThread, MainThreadMarker};
use objc2_app_kit::{
    NSApplication, NSBitmapImageRep, NSCompositingOperation, NSDeviceRGBColorSpace,
    NSGraphicsContext, NSImage, NSImageInterpolation, NSRectFillUsingOperation, NSWorkspace,
    NSWorkspaceIconCreationOptions,
};
use objc2_foundation::{NSBundle, NSData, NSPoint, NSRect, NSSize, NSString};
use std::path::Path;

const ARTWORK_SIZE: isize = 256;

fn artwork(id: Icon) -> anyhow::Result<Retained<NSImage>> {
    NSImage::initWithData(NSImage::alloc(), &NSData::with_bytes(id.png())).context("图标读取失败")
}

fn render(source: &NSImage, size: isize, inset: f64) -> anyhow::Result<Retained<NSBitmapImageRep>> {
    // Null planes let AppKit allocate and own the RGBA buffer.
    let bitmap = unsafe {
        NSBitmapImageRep::initWithBitmapDataPlanes_pixelsWide_pixelsHigh_bitsPerSample_samplesPerPixel_hasAlpha_isPlanar_colorSpaceName_bytesPerRow_bitsPerPixel(
            NSBitmapImageRep::alloc(), std::ptr::null_mut(), size, size, 8, 4, true, false,
            NSDeviceRGBColorSpace, 0, 0,
        )
    }.context("无法创建图标画布")?;
    let context = NSGraphicsContext::graphicsContextWithBitmapImageRep(&bitmap)
        .context("无法绘制应用图标")?;
    let side = size as f64 - 2.0 * inset;
    NSGraphicsContext::saveGraphicsState_class();
    NSGraphicsContext::setCurrentContext(Some(&context));
    NSRectFillUsingOperation(
        NSRect::new(NSPoint::ZERO, bitmap.size()),
        NSCompositingOperation::Clear,
    );
    context.setImageInterpolation(NSImageInterpolation::High);
    source.drawInRect(NSRect::new(
        NSPoint::new(inset, inset),
        NSSize::new(side, side),
    ));
    NSGraphicsContext::restoreGraphicsState_class();
    Ok(bitmap)
}

fn image(id: Icon) -> anyhow::Result<Retained<NSImage>> {
    let source = artwork(id)?;
    // Match the system icon at 1x and 2x. Providing both avoids losing an
    // extra pixel on each edge when AppKit downsamples to small Dock sizes.
    let icon = NSImage::initWithSize(NSImage::alloc(), NSSize::new(128.0, 128.0));
    for (size, inset) in [(128, 12.0), (ARTWORK_SIZE, 25.0)] {
        let bitmap = render(&source, size, inset)?;
        bitmap.setSize(icon.size());
        icon.addRepresentation(&bitmap);
    }
    Ok(icon)
}

// Only migrate the full-bleed image written by v1.12.1. Normalize Finder's
// multiple resolutions before comparing so unrelated custom icons survive.
fn is_legacy_icon(path: &NSString, id: Icon) -> anyhow::Result<bool> {
    let current = NSWorkspace::sharedWorkspace().iconForFile(path);
    let current = render(&current, ARTWORK_SIZE, 0.0)?;
    // Padded icons take the common path without encoding or comparing TIFFs.
    if !current
        .colorAtX_y(0, ARTWORK_SIZE / 2)
        .is_some_and(|edge| edge.alphaComponent() > 0.5)
    {
        return Ok(false);
    }
    let original = artwork(id)?;
    let current = current.TIFFRepresentation();
    let original = render(&original, ARTWORK_SIZE, 0.0)?.TIFFRepresentation();
    Ok(matches!((current, original), (Some(a), Some(b)) if a.isEqualToData(&b)))
}

pub(super) fn set_dock_icon(id: Icon) -> Result<(), String> {
    let marker = MainThreadMarker::new().ok_or("需要在主线程更新图标")?;
    let icon = image(id).map_err(|e| e.to_string())?;
    // The finished bitmap is no longer mutated and is installed on AppKit's main thread.
    unsafe { NSApplication::sharedApplication(marker).setApplicationIconImage(Some(&icon)) };
    Ok(())
}

pub(super) fn sync(id: Icon, restoring: bool) -> anyhow::Result<()> {
    let bundle = NSBundle::mainBundle().bundlePath().to_string();
    sync_bundle(Path::new(&bundle), id, restoring)
}

fn sync_bundle(bundle: &Path, id: Icon, restoring: bool) -> anyhow::Result<()> {
    ensure!(
        bundle.extension().is_some_and(|ext| ext == "app"),
        "未从应用包启动"
    );
    let path = NSString::from_str(bundle.to_str().context("无法读取应用路径")?);
    if restoring && bundle.join("Icon\r").is_file() && !is_legacy_icon(&path, id)? {
        return Ok(());
    }
    let icon = (id != Icon::Rainbow).then(|| image(id)).transpose()?;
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

#[cfg(test)]
mod tests {
    use super::*;

    fn assert_margins(icon: &NSImage) {
        // Measure both the source resolution and the reported Dock size.
        for (size, inset) in [(256, 25), (128, 12), (88, 8), (44, 4)] {
            let bitmap = render(icon, size, 0.0).unwrap();
            let opaque = |x, y| bitmap.colorAtX_y(x, y).unwrap().alphaComponent() >= 0.5;
            for i in 0..size {
                let expected = (inset..size - inset).contains(&i);
                assert_eq!(opaque(i, size / 2), expected, "x={i}, size={size}");
                assert_eq!(opaque(size / 2, i), expected, "y={i}, size={size}");
            }
        }
    }

    #[test]
    fn all_dock_icons_match_the_macos_application_icon_margins() {
        objc2::rc::autoreleasepool(|_| {
            for id in [
                Icon::Yellow,
                Icon::Rainbow,
                Icon::Red,
                Icon::Orange,
                Icon::Green,
                Icon::Cyan,
                Icon::Blue,
                Icon::Purple,
            ] {
                assert_margins(&image(id).unwrap());
            }
        });
    }

    #[test]
    fn finder_icon_migrates_v1121_survives_restart_and_resets() {
        use std::fs;
        let temp = tempfile::tempdir().unwrap();
        let bundle = temp.path().join("图标升级测试.app");
        fs::create_dir_all(bundle.join("Contents")).unwrap();
        let icon = bundle.join("Icon\r");
        objc2::rc::autoreleasepool(|_| {
            let path = NSString::from_str(bundle.to_str().unwrap());
            let old =
                NSImage::initWithData(NSImage::alloc(), &NSData::with_bytes(Icon::Yellow.png()))
                    .unwrap();
            let workspace = NSWorkspace::sharedWorkspace();
            assert!(workspace.setIcon_forFile_options(
                Some(&old),
                &path,
                NSWorkspaceIconCreationOptions::empty()
            ));
            // An unrelated custom icon must be left alone on normal startup.
            let before = icon.metadata().unwrap().modified().unwrap();
            sync_bundle(&bundle, Icon::Blue, true).unwrap();
            assert_eq!(icon.metadata().unwrap().modified().unwrap(), before);
            sync_bundle(&bundle, Icon::Yellow, true).unwrap();
            assert_margins(&workspace.iconForFile(&path));

            // A replaced app bundle no longer has the Finder resource fork.
            sync_bundle(&bundle, Icon::Rainbow, false).unwrap();
            assert!(!icon.exists());
            sync_bundle(&bundle, Icon::Yellow, true).unwrap();
            assert!(icon.is_file(), "a runtime Dock icon alone is lost on quit");
            let changed = icon.metadata().unwrap().modified().unwrap();
            sync_bundle(&bundle, Icon::Yellow, true).unwrap();
            assert_eq!(icon.metadata().unwrap().modified().unwrap(), changed);
            sync_bundle(&bundle, Icon::Blue, false).unwrap();
            assert_margins(&workspace.iconForFile(&path));
            sync_bundle(&bundle, Icon::Rainbow, false).unwrap();
            assert!(!icon.exists());
            assert_eq!(fs::read_dir(bundle.join("Contents")).unwrap().count(), 0);
            assert!(sync_bundle(temp.path(), Icon::Yellow, false).is_err());
        });
    }
}
