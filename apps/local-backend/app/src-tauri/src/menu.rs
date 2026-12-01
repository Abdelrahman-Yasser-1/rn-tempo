//! The app menu is separate from the tray. Only the serializable spec mapping is unit tested.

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

/// Pure mapping: branding, disabled explanations, role selection and tray-safe command IDs.
fn menu_specs(model: &[ModelEntry]) -> Vec<MenuSpec> {
    model
        .iter()
        .map(|entry| {
            if let Some(children) = &entry.children {
                let mut specs = Vec::new();
                for child in children {
                    if matches!(
                        child.role.as_ref(),
                        Some(NativeRole::Hide | NativeRole::Quit | NativeRole::Cut)
                    ) {
                        specs.push(MenuSpec::Separator);
                    }
                    specs.extend(menu_specs(std::slice::from_ref(child)));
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
                let title = match role {
                    NativeRole::About => format!("About {}", crate::brand::PRODUCT_NAME),
                    NativeRole::Hide => format!("Hide {}", crate::brand::PRODUCT_NAME),
                    NativeRole::Quit => format!("Quit {}", crate::brand::PRODUCT_NAME),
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
    for spec in menu_specs(&model) {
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
    if let Some(id) = event.id().as_ref().strip_prefix("command:") {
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
        let specs = menu_specs(&model(serde_json::json!([{
            "id": "Backend", "title": "Backend", "enabled": true, "children": [
                { "id": "backend:start-stop", "title": "Start shop", "enabled": true, "accelerator": "CmdOrCtrl+Shift+s" },
                { "id": "backend:restart", "title": "Restart shop", "enabled": false, "disabledReason": "Start a backend you can manage" }
            ]
        }])));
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
        let specs = menu_specs(&model(serde_json::json!([{
            "id": "app", "title": "old name", "enabled": true, "children": [
                { "id": "native.about", "title": "old about", "enabled": true, "role": "about" },
                { "id": "native.hide", "title": "old hide", "enabled": true, "role": "hide" },
                { "id": "native.quit", "title": "old quit", "enabled": true, "role": "quit" }
            ]
        }])));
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
        let specs = menu_specs(&model(serde_json::json!([{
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
        }])));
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
}
