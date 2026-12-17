use super::{shortcuts, Icon};
use std::{fs, path::Path};
use windows::{
    core::{Interface, HSTRING},
    Win32::{
        System::Com::{CoCreateInstance, IPersistFile, CLSCTX_INPROC_SERVER, STGM_READ},
        UI::Shell::{IShellLinkW, ShellLink, SLGP_RAWPATH},
    },
};

#[test]
fn real_shell_links_keep_arguments_and_only_the_current_installation_changes() {
    let tmp = tempfile::tempdir().unwrap();
    let dir = tmp.path();
    let exe = std::env::current_exe().unwrap();
    let other = dir.join(exe.file_name().unwrap());
    fs::write(&other, b"different installation").unwrap();
    let cache = dir.join("icons");
    let ours = dir.join("自定义快捷方式.LNK");
    let theirs = dir.join("WeNote.lnk");
    // All operations use a private directory. No real desktop or pinned items are accessed.
    let _com = shortcuts::Apartment::new().unwrap();
    unsafe {
        let create = |path: &Path, target: &Path| {
            let link: IShellLinkW =
                CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).unwrap();
            link.SetPath(&HSTRING::from(target)).unwrap();
            link.SetArguments(&HSTRING::from("--open 笔记")).unwrap();
            link.cast::<IPersistFile>()
                .unwrap()
                .Save(&HSTRING::from(path), true)
                .unwrap();
        };
        create(&ours, &exe);
        create(&theirs, &other);
        let untouched = fs::read(&theirs).unwrap();
        for color in [Icon::Yellow, Icon::Purple, Icon::Rainbow] {
            let icon = super::shortcut_icon(&exe, &cache, color).unwrap();
            shortcuts::update_folder(dir, &exe, &icon).unwrap();
            let link: IShellLinkW =
                CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).unwrap();
            link.cast::<IPersistFile>()
                .unwrap()
                .Load(&HSTRING::from(ours.as_path()), STGM_READ)
                .unwrap();
            let mut buf = [0; 1024];
            let mut index = -1;
            link.GetIconLocation(&mut buf, &mut index).unwrap();
            assert_eq!(index, 0);
            assert_eq!(shortcuts::path(&buf), icon);
            link.GetPath(&mut buf, std::ptr::null_mut(), SLGP_RAWPATH.0 as u32)
                .unwrap();
            assert_eq!(shortcuts::path(&buf), exe);
            link.GetArguments(&mut buf).unwrap();
            assert_eq!(shortcuts::path(&buf), Path::new("--open 笔记"));
            assert_eq!(fs::read(&theirs).unwrap(), untouched);
        }
    }
}
