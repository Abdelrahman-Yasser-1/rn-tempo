//! The main window's capability file. `tauri` refuses a window command that is not listed, and the failure only
//! shows in the dev log, so the permissions the shell relies on are pinned here.

fn permissions() -> Vec<String> {
    let text = std::fs::read_to_string(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/capabilities/default.json"
    ))
    .expect("read the capability file");
    let json: serde_json::Value = serde_json::from_str(&text).expect("the capability file is JSON");
    json["permissions"]
        .as_array()
        .expect("permissions is a list")
        .iter()
        .filter_map(|entry| entry.as_str().map(str::to_owned))
        .collect()
}

#[test]
fn ac_m17_a_double_click_on_the_title_bar_may_toggle_maximize() {
    // `data-tauri-drag-region` calls `internal_toggle_maximize` on a double-click (macOS Zoom), and
    // `start_dragging` on a press.
    let listed = permissions();
    for needed in [
        "core:window:allow-internal-toggle-maximize",
        "core:window:allow-start-dragging",
    ] {
        assert!(listed.iter().any(|p| p == needed), "missing {needed}");
    }
}

#[test]
fn ac_m17_the_title_bar_does_not_ask_for_full_screen() {
    // Zoom keeps the window in its Space; `set_fullscreen` would move it to a new one.
    assert!(!permissions().iter().any(|p| p.contains("fullscreen")));
}
