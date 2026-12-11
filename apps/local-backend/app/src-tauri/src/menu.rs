//! The app menu is separate from the tray. Only the serializable spec mapping is unit tested.
//!
//! The frontend builds one model per platform (T17.C16): macOS gets the app menu, Windows and Linux put Quit or
//! Exit at the end of File and About at the end of Help. This module also drops any predefined role the platform's
//! menu cannot show, and on Linux, where the Quit role does not exist, it adds an ordinary Quit item instead.

use serde::Deserialize;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter};

#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum NativeRole {
    About,
    Hide,
    Quit,
    Undo,
    Redo,
    Cut,
    Copy,
    Paste,
    SelectAll,
    Minimize,
    Maximize,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelEntry {
    id: String,
    title: String,
    enabled: bool,
    disabled_reason: Option<String>,
    accelerator: Option<String>,
    role: Option<NativeRole>,
    children: Option<Vec<ModelEntry>>,
}

#[derive(Debug, PartialEq, Eq)]
enum MenuSpec {
    Submenu {
        title: String,
        children: Vec<MenuSpec>,
    },
    Item {
        id: String,
        title: String,
        enabled: bool,
        accelerator: Option<String>,
    },
    Native {
        role: NativeRole,
        title: String,
    },
    Separator,
}

/// The menu id of Linux's Quit item, which stands in for the Quit role that Linux menus lack.
const QUIT_ID: &str = "native:quit";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Os {
    Mac,
    Windows,
    Linux,
}

impl Os {
    fn current() -> Self {
        if cfg!(target_os = "macos") {
            Os::Mac
        } else if cfg!(target_os = "windows") {
            Os::Windows
        } else {
            Os::Linux
        }
    }
}

/// Predefined roles each platform's menu can show (Tauri: undo and redo are macOS-only; hide, minimize and
/// maximize do nothing on Linux). Quit on Linux is handled by `menu_specs`.
fn supported(role: &NativeRole, os: Os) -> bool {
    match role {
        NativeRole::Undo | NativeRole::Redo => os == Os::Mac,
        NativeRole::Hide | NativeRole::Minimize | NativeRole::Maximize => os != Os::Linux,
        _ => true,
    }
}

/// Pure mapping: branding, disabled explanations, role selection and tray-safe command IDs.
fn menu_specs(model: &[ModelEntry], os: Os) -> Vec<MenuSpec> {
    model
        .iter()
        .filter(|entry| entry.role.as_ref().is_none_or(|role| supported(role, os)))
        .map(|entry| {
            if let Some(children) = &entry.children {
                let mut specs = Vec::new();
                for child in children {
                    let rule = matches!(
                        child.role.as_ref(),
                        Some(
                            NativeRole::About
                                | NativeRole::Hide
                                | NativeRole::Quit
                                | NativeRole::Cut
                        )
                    );
                    let shown = menu_specs(std::slice::from_ref(child), os);
                    // A separator sets a role group apart, but never opens a menu.
                    if rule && !specs.is_empty() && !shown.is_empty() {
                        specs.push(MenuSpec::Separator);
                    }
                    specs.extend(shown);
                }
                return MenuSpec::Submenu {
                    title: if entry.id == "app" {
                        crate::brand::PRODUCT_NAME.to_string()
                    } else {
                        entry.title.clone()
                    },
                    children: specs,
                };
            }
            if let Some(role) = &entry.role {
                if *role == NativeRole::Quit && os == Os::Linux {
                    return MenuSpec::Item {
                        id: QUIT_ID.into(),
                        title: entry.title.clone(),
                        enabled: true,
                        accelerator: Some("CmdOrCtrl+Q".into()),
                    };
                }
                // Quit keeps the frontend's per-platform title: Quit and the product name on macOS, Exit on Windows.
                let title = match role {
                    NativeRole::About => format!("About {}", crate::brand::PRODUCT_NAME),
                    NativeRole::Hide => format!("Hide {}", crate::brand::PRODUCT_NAME),
                    _ => entry.title.clone(),
                };
                return MenuSpec::Native {
                    role: role.clone(),
                    title,
                };
            }
            MenuSpec::Item {
                id: format!("command:{}", entry.id),
                title: match (&entry.disabled_reason, entry.enabled) {
                    (Some(reason), false) => format!("{} — {}", entry.title, reason),
                    _ => entry.title.clone(),
                },
                enabled: entry.enabled,
                accelerator: entry.accelerator.clone(),
            }
        })
        .collect()
}

fn native_item(
    app: &AppHandle,
    role: &NativeRole,
    title: &str,
) -> tauri::Result<PredefinedMenuItem<tauri::Wry>> {
    let text = Some(title);
    match role {
        NativeRole::About => PredefinedMenuItem::about(app, text, None),
        NativeRole::Hide => PredefinedMenuItem::hide(app, text),
        NativeRole::Quit => PredefinedMenuItem::quit(app, text),
        NativeRole::Undo => PredefinedMenuItem::undo(app, text),
        NativeRole::Redo => PredefinedMenuItem::redo(app, text),
        NativeRole::Cut => PredefinedMenuItem::cut(app, text),
        NativeRole::Copy => PredefinedMenuItem::copy(app, text),
        NativeRole::Paste => PredefinedMenuItem::paste(app, text),
        NativeRole::SelectAll => PredefinedMenuItem::select_all(app, text),
        NativeRole::Minimize => PredefinedMenuItem::minimize(app, text),
        NativeRole::Maximize => PredefinedMenuItem::maximize(app, text),
    }
}

fn submenu(app: &AppHandle, title: &str, specs: &[MenuSpec]) -> tauri::Result<Submenu<tauri::Wry>> {
    let menu = Submenu::new(app, title, true)?;
    for spec in specs {
        match spec {
            MenuSpec::Submenu { title, children } => {
                menu.append(&submenu(app, title, children)?)?
            }
            MenuSpec::Native { role, title } => menu.append(&native_item(app, role, title)?)?,
            MenuSpec::Separator => menu.append(&PredefinedMenuItem::separator(app)?)?,
            MenuSpec::Item {
                id,
                title,
                enabled,
                accelerator,
            } => {
                menu.append(&MenuItem::with_id(
                    app,
                    id.as_str(),
                    title,
                    *enabled,
                    accelerator.as_deref(),
                )?)?;
            }
        }
    }
    Ok(menu)
}

#[tauri::command]
pub fn set_menu(app: AppHandle, model: Vec<ModelEntry>) -> Result<(), String> {
    let menu = Menu::new(&app).map_err(|error| error.to_string())?;
    for spec in menu_specs(&model, Os::current()) {
        if let MenuSpec::Submenu { title, children } = spec {
            let child = submenu(&app, &title, &children).map_err(|error| error.to_string())?;
            menu.append(&child).map_err(|error| error.to_string())?;
        }
    }
    app.set_menu(menu).map_err(|error| error.to_string())?;
    Ok(())
}

/// Registered once. The prefix isolates app menu events from the unchanged tray handler.
pub fn on_command(app: &AppHandle, event: tauri::menu::MenuEvent) {
    if event.id().as_ref() == QUIT_ID {
        // Same path as the tray's Quit: the exit event stops the fleet.
        app.exit(0);
    } else if let Some(id) = event.id().as_ref().strip_prefix("command:") {
        let _ = app.emit("menu://command", id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn model(value: serde_json::Value) -> Vec<ModelEntry> {
        serde_json::from_value(value).expect("valid frontend menu model")
    }

    #[test]
    fn commands_preserve_state_accelerators_and_disabled_explanations() {
        let specs = menu_specs(
            &model(serde_json::json!([{
                "id": "Backend", "title": "Backend", "enabled": true, "children": [
                    { "id": "backend:start-stop", "title": "Start shop", "enabled": true, "accelerator": "CmdOrCtrl+Shift+s" },
                    { "id": "backend:restart", "title": "Restart shop", "enabled": false, "disabledReason": "Start a backend you can manage" }
                ]
            }])),
            Os::Mac,
        );
        assert_eq!(
            specs,
            vec![MenuSpec::Submenu {
                title: "Backend".into(),
                children: vec![
                    MenuSpec::Item {
                        id: "command:backend:start-stop".into(),
                        title: "Start shop".into(),
                        enabled: true,
                        accelerator: Some("CmdOrCtrl+Shift+s".into())
                    },
                    MenuSpec::Item {
                        id: "command:backend:restart".into(),
                        title: "Restart shop — Start a backend you can manage".into(),
                        enabled: false,
                        accelerator: None
                    },
                ],
            }]
        );
    }

    #[test]
    fn app_brand_and_predefined_roles_are_not_frontend_command_events() {
        let specs = menu_specs(
            &model(serde_json::json!([{
                "id": "app", "title": "old name", "enabled": true, "children": [
                    { "id": "native.about", "title": "old about", "enabled": true, "role": "about" },
                    { "id": "native.hide", "title": "old hide", "enabled": true, "role": "hide" },
                    { "id": "native.quit", "title": format!("Quit {}", crate::brand::PRODUCT_NAME), "enabled": true, "role": "quit" }
                ]
            }])),
            Os::Mac,
        );
        assert_eq!(
            specs,
            vec![MenuSpec::Submenu {
                title: crate::brand::PRODUCT_NAME.into(),
                children: vec![
                    MenuSpec::Native {
                        role: NativeRole::About,
                        title: format!("About {}", crate::brand::PRODUCT_NAME)
                    },
                    MenuSpec::Separator,
                    MenuSpec::Native {
                        role: NativeRole::Hide,
                        title: format!("Hide {}", crate::brand::PRODUCT_NAME)
                    },
                    MenuSpec::Separator,
                    MenuSpec::Native {
                        role: NativeRole::Quit,
                        title: format!("Quit {}", crate::brand::PRODUCT_NAME)
                    },
                ],
            }]
        );
    }

    #[test]
    fn edit_roles_and_nested_appearance_survive_mapping() {
        let specs = menu_specs(
            &model(serde_json::json!([{
                "id": "Edit", "title": "Edit", "enabled": true, "children": [
                    { "id": "native.undo", "title": "Undo", "enabled": true, "role": "undo" },
                    { "id": "native.redo", "title": "Redo", "enabled": true, "role": "redo" },
                    { "id": "native.cut", "title": "Cut", "enabled": true, "role": "cut" },
                    { "id": "native.copy", "title": "Copy", "enabled": true, "role": "copy" },
                    { "id": "native.paste", "title": "Paste", "enabled": true, "role": "paste" },
                    { "id": "native.selectAll", "title": "Select all", "enabled": true, "role": "selectAll" }
                ]
            }, {
                "id": "View", "title": "View", "enabled": true, "children": [{
                    "id": "appearance", "title": "Appearance", "enabled": true, "children": [
                        { "id": "app:appearance:system", "title": "System", "enabled": true }
                    ]
                }]
            }])),
            Os::Mac,
        );
        let MenuSpec::Submenu { children, .. } = &specs[0] else {
            panic!("Edit submenu")
        };
        assert_eq!(
            children
                .iter()
                .filter(|entry| matches!(entry, MenuSpec::Native { .. }))
                .count(),
            6
        );
        let MenuSpec::Submenu { children, .. } = &specs[1] else {
            panic!("View submenu")
        };
        assert!(
            matches!(&children[0], MenuSpec::Submenu { title, children } if title == "Appearance" && children.len() == 1)
        );
    }

    fn file_and_edit(quit: &str) -> Vec<ModelEntry> {
        model(serde_json::json!([{
            "id": "File", "title": "File", "enabled": true, "children": [
                { "id": "backend:new", "title": "New backend…", "enabled": true, "accelerator": "CmdOrCtrl+n" },
                { "id": "native.quit", "title": quit, "enabled": true, "role": "quit" }
            ]
        }, {
            "id": "Edit", "title": "Edit", "enabled": true, "children": [
                { "id": "native.undo", "title": "Undo", "enabled": true, "role": "undo" },
                { "id": "native.cut", "title": "Cut", "enabled": true, "role": "cut" },
                { "id": "native.paste", "title": "Paste", "enabled": true, "role": "paste" }
            ]
        }, {
            "id": "Window", "title": "Window", "enabled": true, "children": [
                { "id": "native.minimize", "title": "Minimize", "enabled": true, "role": "minimize" },
                { "id": "backend:stop-all", "title": "Stop all backends", "enabled": true }
            ]
        }]))
    }

    fn new_item() -> MenuSpec {
        MenuSpec::Item {
            id: "command:backend:new".into(),
            title: "New backend…".into(),
            enabled: true,
            accelerator: Some("CmdOrCtrl+n".into()),
        }
    }

    fn stop_all() -> MenuSpec {
        MenuSpec::Item {
            id: "command:backend:stop-all".into(),
            title: "Stop all backends".into(),
            enabled: true,
            accelerator: None,
        }
    }

    #[test]
    fn windows_exits_from_file_and_drops_the_roles_it_cannot_show() {
        let specs = menu_specs(&file_and_edit("Exit"), Os::Windows);
        assert_eq!(
            specs,
            vec![
                MenuSpec::Submenu {
                    title: "File".into(),
                    children: vec![
                        new_item(),
                        MenuSpec::Separator,
                        MenuSpec::Native {
                            role: NativeRole::Quit,
                            title: "Exit".into()
                        },
                    ],
                },
                MenuSpec::Submenu {
                    title: "Edit".into(),
                    children: vec![
                        MenuSpec::Native {
                            role: NativeRole::Cut,
                            title: "Cut".into()
                        },
                        MenuSpec::Native {
                            role: NativeRole::Paste,
                            title: "Paste".into()
                        },
                    ],
                },
                MenuSpec::Submenu {
                    title: "Window".into(),
                    children: vec![
                        MenuSpec::Native {
                            role: NativeRole::Minimize,
                            title: "Minimize".into()
                        },
                        stop_all(),
                    ],
                },
            ]
        );
    }

    #[test]
    fn linux_quits_through_an_ordinary_item() {
        let specs = menu_specs(&file_and_edit("Quit"), Os::Linux);
        let MenuSpec::Submenu { children, .. } = &specs[0] else {
            panic!("File submenu")
        };
        assert_eq!(
            children.last(),
            Some(&MenuSpec::Item {
                id: QUIT_ID.into(),
                title: "Quit".into(),
                enabled: true,
                accelerator: Some("CmdOrCtrl+Q".into()),
            })
        );
        assert_eq!(
            specs[2],
            MenuSpec::Submenu {
                title: "Window".into(),
                children: vec![stop_all()],
            }
        );
    }
}
