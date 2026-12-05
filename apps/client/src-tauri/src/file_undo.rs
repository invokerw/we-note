use tauri::{
    menu::{Menu, MenuItem, MenuItemKind, PredefinedMenuItem, Submenu},
    AppHandle, Manager, State, Wry,
};

pub const MENU_ID: &str = "wenote-file-undo";

pub struct EditMenu {
    edit: Submenu<Wry>,
    text_undo: PredefinedMenuItem<Wry>,
    file_undo: MenuItem<Wry>,
}

pub fn menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let menu = Menu::default(app)?;
    for item in menu.items()? {
        let MenuItemKind::Submenu(edit) = item else {
            continue;
        };
        if edit.text()? != "Edit" {
            continue;
        }
        // Keep AppKit's responder-chain Undo for text fields, WebKit and embedded editors.
        if let Some(MenuItemKind::Predefined(text_undo)) = edit.items()?.into_iter().next() {
            edit.set_text("编辑")?;
            let file_undo = MenuItem::with_id(app, MENU_ID, "撤销移动", false, Some("Cmd+Z"))?;
            app.manage(EditMenu {
                edit,
                text_undo,
                file_undo,
            });
        }
        break;
    }
    Ok(menu)
}

#[tauri::command]
pub fn set_file_undo(menu: State<'_, EditMenu>, count: Option<usize>) -> Result<(), String> {
    fn update(menu: &EditMenu, count: Option<usize>) -> tauri::Result<()> {
        let file_active = menu.edit.get(MENU_ID).is_some();
        if let Some(n) = count {
            let title = if n == 0 {
                "撤销移动".into()
            } else {
                format!("撤销移动 {n} 项")
            };
            menu.file_undo.set_text(title)?;
            menu.file_undo.set_enabled(n > 0)?;
            if !file_active {
                menu.edit.remove(&menu.text_undo)?;
                menu.edit.prepend(&menu.file_undo)?;
            }
        } else if file_active {
            menu.edit.remove(&menu.file_undo)?;
            menu.edit.prepend(&menu.text_undo)?;
        }
        Ok(())
    }
    update(&menu, count).map_err(|err| err.to_string())
}
