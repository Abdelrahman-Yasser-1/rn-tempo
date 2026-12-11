//! Signal tray: fleet status, per-backend toggles and global actions.

use std::path::PathBuf;
use std::time::Duration;

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{TrayIcon, TrayIconBuilder};
use tauri::{AppHandle, Manager};

use crate::engine;
use crate::fleet::RunState;
use crate::registry;
use crate::state::AppState;

const TRAY_ID: &str = "main";
const REFRESH_EVERY: Duration = Duration::from_secs(3);

/// One tray entry: a project and whether its server runs.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Entry {
    pub path: PathBuf,
    pub name: String,
    pub state: RunState,
    pub port: Option<u16>,
}

pub fn label(entry: &Entry) -> String {
    let status = match entry.state {
        RunState::Running => entry
            .port
            .map_or_else(|| "Running".into(), |port| format!("Running :{port}")),
        RunState::Starting => "Starting…".into(),
        RunState::Stopped => "Stopped".into(),
        RunState::Error => "Could not start".into(),
    };
    let action = if entry.state == RunState::Running {
        "Stop"
    } else {
        "Start"
    };
    format!("{} — {status} — {action}", entry.name)
}

fn header(entries: &[Entry]) -> String {
    let running = entries
        .iter()
        .filter(|entry| entry.state == RunState::Running)
        .count();
    format!("{running} of {} backends running", entries.len())
}

/// Windows menus say Exit; macOS and Linux say Quit (T17.C16). The tray menu is otherwise the same on all three.
fn quit_label(windows: bool) -> &'static str {
    if windows {
        "Exit"
    } else {
        "Quit"
    }
}

pub fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn entries(app: &AppHandle) -> Vec<Entry> {
    let Ok(dir) = app.path().app_data_dir() else {
        return Vec::new();
    };
    let state = app.state::<AppState>();
    registry::load(&dir)
        .into_iter()
        .filter_map(|path| {
            let path = std::fs::canonicalize(path).ok()?;
            let status = state.fleet.status(&path);
            Some(Entry {
                state: status.state,
                port: status.port,
                name: status.name,
                path,
            })
        })
        .collect()
}

fn build_menu(app: &AppHandle, entries: &[Entry]) -> tauri::Result<Menu<tauri::Wry>> {
    let menu = Menu::new(app)?;
    menu.append(&MenuItem::with_id(
        app,
        "status",
        header(entries),
        false,
        None::<&str>,
    )?)?;
    for (index, entry) in entries.iter().enumerate() {
        menu.append(&MenuItem::with_id(
            app,
            format!("toggle:{index}"),
            label(entry),
            entry.state != RunState::Starting,
            None::<&str>,
        )?)?;
    }
    menu.append(&PredefinedMenuItem::separator(app)?)?;
    menu.append(&MenuItem::with_id(
        app,
        "stop-all",
        "Stop all",
        entries.iter().any(|entry| entry.state == RunState::Running),
        None::<&str>,
    )?)?;
    menu.append(&PredefinedMenuItem::separator(app)?)?;
    menu.append(&MenuItem::with_id(
        app,
        "open",
        format!("Open {}", crate::brand::PRODUCT_NAME),
        true,
        None::<&str>,
    )?)?;
    menu.append(&MenuItem::with_id(
        app,
        "quit",
        quit_label(cfg!(target_os = "windows")),
        true,
        Some("CmdOrCtrl+q"),
    )?)?;
    Ok(menu)
}

fn apply(app: &AppHandle, entries: Vec<Entry>) {
    let state = app.state::<AppState>();
    if let Ok(mut projects) = state.tray_projects.lock() {
        *projects = entries.iter().map(|entry| entry.path.clone()).collect();
    }
    let handle = app.clone();
    // Menus are built on the main thread.
    let _ = app.run_on_main_thread(move || {
        if let (Some(tray), Ok(menu)) = (handle.tray_by_id(TRAY_ID), build_menu(&handle, &entries))
        {
            let _ = tray.set_menu(Some(menu));
        }
    });
}

fn toggle(app: &AppHandle, index: usize) {
    let state = app.state::<AppState>();
    let path = state
        .tray_projects
        .lock()
        .ok()
        .and_then(|projects| projects.get(index).cloned());
    let Some(path) = path else { return };
    let handle = app.clone();
    std::thread::spawn(move || {
        let state = handle.state::<AppState>();
        state.remember_backend(&path);
        if matches!(state.fleet.status(&path).state, RunState::Running) {
            state.fleet.stop(&path);
        } else if let Ok(launch) = engine::engine_launch(state.login_path()) {
            state.fleet.start(&launch, &path, None);
        }
        apply(&handle, entries(&handle));
    });
}

pub fn build(app: &AppHandle) -> tauri::Result<TrayIcon> {
    let menu = build_menu(app, &[])?;
    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .show_menu_on_left_click(true)
        .tooltip(crate::brand::TAURI_TRAY_TOOLTIP)
        .on_menu_event(|app, event| {
            let id = event.id.as_ref();
            if let Some(index) = id
                .strip_prefix("toggle:")
                .and_then(|n| n.parse::<usize>().ok())
            {
                toggle(app, index);
            } else if id == "stop-all" {
                let handle = app.clone();
                std::thread::spawn(move || {
                    handle.state::<AppState>().fleet.stop_all();
                    apply(&handle, entries(&handle));
                });
            } else if id == "open" {
                show_window(app);
            } else if id == "quit" {
                app.exit(0);
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    let tray = builder.build(app)?;
    // Keep the menu current: backends are started and stopped from the window too.
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let mut last: Vec<Entry> = Vec::new();
        loop {
            let worker = handle.clone();
            if let Ok(current) =
                tauri::async_runtime::spawn_blocking(move || entries(&worker)).await
            {
                if current != last {
                    apply(&handle, current.clone());
                    last = current;
                }
            }
            tokio::time::sleep(REFRESH_EVERY).await;
        }
    });
    Ok(tray)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn labels_show_the_action() {
        let entry = |running| Entry {
            path: "/p".into(),
            name: "demo".into(),
            state: if running {
                RunState::Running
            } else {
                RunState::Stopped
            },
            port: None,
        };
        assert_eq!(label(&entry(true)), "demo — Running — Stop");
        assert_eq!(label(&entry(false)), "demo — Stopped — Start");
    }
    #[test]
    fn quit_says_exit_on_windows() {
        assert_eq!(quit_label(true), "Exit");
        assert_eq!(quit_label(false), "Quit");
    }
    #[test]
    fn status_words_ports_and_fleet_counts() {
        let entry = |state, port| Entry {
            path: "/p".into(),
            name: "shop".into(),
            state,
            port,
        };
        assert_eq!(
            label(&entry(RunState::Running, Some(8443))),
            "shop — Running :8443 — Stop"
        );
        assert_eq!(
            label(&entry(RunState::Error, None)),
            "shop — Could not start — Start"
        );
        assert_eq!(
            label(&entry(RunState::Starting, None)),
            "shop — Starting… — Start"
        );
        assert_eq!(header(&[]), "0 of 0 backends running");
        assert_eq!(
            header(&[
                entry(RunState::Running, Some(8443)),
                entry(RunState::Stopped, None),
                entry(RunState::Error, None)
            ]),
            "1 of 3 backends running"
        );
    }
}
