use super::{shortcut_icon, Icon};
use anyhow::{Context, Result};
use std::{
    ffi::OsString,
    fs,
    os::windows::ffi::OsStringExt,
    path::{Path, PathBuf},
};
use tauri::{AppHandle, Manager};
use windows::{
    core::{Interface, GUID, HSTRING},
    Win32::{
        System::Com::{
            CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, IPersistFile,
            CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, STGM_READ,
        },
        UI::Shell::{
            FOLDERID_Desktop, FOLDERID_Programs, FOLDERID_UserPinned, IShellLinkW, SHChangeNotify,
            SHGetKnownFolderPath, SetCurrentProcessExplicitAppUserModelID, ShellLink,
            KF_FLAG_DONT_VERIFY, SHCNE_UPDATEITEM, SHCNF_FLUSHNOWAIT, SHCNF_PATHW,
        },
    },
};

// Match the AppUserModelID on the NSIS shortcuts before creating the first window.
pub(crate) fn set_taskbar_id(identifier: &str) {
    if let Err(err) = unsafe { SetCurrentProcessExplicitAppUserModelID(&HSTRING::from(identifier)) }
    {
        eprintln!("无法设置任务栏应用标识：{err}");
    }
}

// Every successful CoInitializeEx, including S_FALSE, needs a matching call on the same thread.
pub(super) struct Apartment;
impl Apartment {
    pub(super) fn new() -> windows::core::Result<Self> {
        unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()? };
        Ok(Self)
    }
}
impl Drop for Apartment {
    fn drop(&mut self) {
        unsafe { CoUninitialize() };
    }
}

fn folder(id: &GUID) -> windows::core::Result<PathBuf> {
    // SHGetKnownFolderPath returns a CoTaskMem-allocated, null-terminated string.
    unsafe {
        let raw = SHGetKnownFolderPath(id, KF_FLAG_DONT_VERIFY, None)?;
        let dir = PathBuf::from(OsString::from_wide(raw.as_wide()));
        CoTaskMemFree(Some(raw.0.cast()));
        Ok(dir)
    }
}

pub(super) fn path(buffer: &[u16]) -> PathBuf {
    let end = buffer.iter().position(|&c| c == 0).unwrap_or(buffer.len());
    PathBuf::from(OsString::from_wide(&buffer[..end]))
}

fn update_link(file: &Path, exe: &Path, icon: &Path) -> Result<()> {
    let name = HSTRING::from(file);
    // The caller owns an STA. Use a fresh COM object per link and never Resolve or
    // launch the target. GetPath without SLGP_RAWPATH expands shell variables.
    unsafe {
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        let persist: IPersistFile = link.cast()?;
        let mut buffer = vec![0; 32768];
        if persist.Load(&name, STGM_READ).is_err()
            || link.GetPath(&mut buffer, std::ptr::null_mut(), 0).is_err()
            || !path(&buffer)
                .as_os_str()
                .eq_ignore_ascii_case(exe.as_os_str())
        {
            // Broken links and non-file shell items cannot be attributed to this installation.
            return Ok(());
        }
        let mut index = 0;
        link.GetIconLocation(&mut buffer, &mut index)?;
        if index == 0 && path(&buffer) == icon {
            return Ok(());
        }
        link.SetIconLocation(&HSTRING::from(icon), 0)?;
        persist.Save(&name, true)?;
        // Refresh only this item, preserving the user's pins and Explorer's other caches.
        SHChangeNotify(
            SHCNE_UPDATEITEM,
            SHCNF_PATHW | SHCNF_FLUSHNOWAIT,
            Some(name.as_ptr().cast()),
            None,
        );
    }
    Ok(())
}

pub(super) fn update_folder(dir: &Path, exe: &Path, icon: &Path) -> Result<()> {
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(e.into()),
    };
    let mut result = Ok(());
    for entry in entries {
        let entry = entry?;
        let file = entry.path();
        if file
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("lnk"))
            && entry.file_type()?.is_file()
        {
            if let Err(err) = update_link(&file, exe, icon) {
                result = Err(err.context("无法更改快捷方式"));
            }
        }
    }
    result
}

pub(super) fn sync(app: &AppHandle, id: Icon) -> Result<()> {
    let _com = Apartment::new()?;
    let exe = std::env::current_exe()?;
    let cache = app.path().app_local_data_dir()?.join("shortcut-icons");
    let icon = shortcut_icon(&exe, &cache, id)?;
    let mut result = Ok(());
    // NSIS places the menu shortcut directly in Programs or in a product group.
    for root in [FOLDERID_Desktop, FOLDERID_Programs, FOLDERID_UserPinned] {
        let mut dir = match folder(&root) {
            Ok(dir) => dir,
            Err(err) => {
                result = Err(err.into());
                continue;
            }
        };
        if root == FOLDERID_UserPinned {
            dir.push("TaskBar");
        }
        if let Err(err) = update_folder(&dir, &exe, &icon) {
            result = Err(err);
        }
        if root == FOLDERID_Programs {
            let group = dir.join(app.package_info().name.as_str());
            if let Err(err) = update_folder(&group, &exe, &icon) {
                result = Err(err);
            }
        }
    }
    result.context("快捷方式同步未完成")
}
