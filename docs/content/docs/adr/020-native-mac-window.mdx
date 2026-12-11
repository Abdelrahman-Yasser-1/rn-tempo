---
title: "ADR-020: Native Mac window"
description: "Overlay title bar, traffic lights and native sidebar material"
---

- **Status:** superseded by [ADR-021](021-cross-platform-window.mdx) · 2026-12-11 (accepted 2026-12-01)
- **Task:** T17.C8

## Context

Signal's window chrome (screens A7 and E1) puts the macOS traffic lights in
the sidebar strip beside a 52px toolbar. The sidebar should show the desktop
through the system material while content remains opaque.

## Decision

Use Tauri's `Overlay` title bar with `hiddenTitle: true`, `decorations: true`
and `trafficLightPosition: { x: 18, y: 20 }`. Preserve the main window's label,
title and initial size; its minimum size becomes 800 by 600.

Enable `transparent: true` and `windowEffects: { effects: ["sidebar"] }`.
The desktop page and shell background are transparent. Content uses `--md-bg`;
the Mac sidebar uses `--md-sidebar` without CSS backdrop filtering, because
the native material supplies the blur. The platform attribute follows the
existing build-mode transport selection at startup. A separate OS attribute
limits the Mac material tint and traffic-light gap to macOS.

Until T17.C9 replaces the shell, the existing title row carries the 78px left
reservation and a 52px height. Both it and the current toolbar carry
`data-tauri-drag-region`. Buttons and other controls remain interactive.
The main-window capability grants `core:window:allow-start-dragging` because
Tauri's injected drag handler invokes that command. C9 moves these rules to
the new sidebar strip and unified toolbar.

## Verified API behavior

Checked on 2026-12-01 against the [Tauri configuration reference](https://tauri.app/reference/config/)
and pinned Tauri 2.12.4 / tauri-runtime 2.12.3 sources:

- Overlay extends content beneath a transparent title bar; the traffic lights
  remain visible, so content must reserve space for them.
- Custom traffic-light positioning requires Overlay and decorations, supported
  since Tauri 2.4. `hiddenTitle` removes the window title text.
- The sidebar effect requires a transparent window and transparent page regions.
- `macOSPrivateApi` is a no-op since Tauri 2.12.1. We do not set it or enable
  the Cargo private-API feature. This change uses no private API.

The [window API reference](https://tauri.app/reference/javascript/api/namespacewindow/)
documents `startDragging` and its permission requirement. The pinned injected
drag handler also confirms that the HTML drag attribute uses this command.

## Platform behavior and verification

macOS shows system traffic lights and sidebar material. Windows and Linux keep
their system window buttons and a solid `--md-panel` sidebar, with no Mac
traffic-light reservation. Windows ignores the sidebar effect; effects do
nothing on Linux. Web mode keeps opaque page surfaces and a solid `--md-panel`
sidebar, with no traffic lights or reserved gap.

Automated frontend checks and Rust compilation validate the integration.
The owner must run `yarn tauri dev` to confirm traffic-light placement at
18,20, desktop visibility through the sidebar, and dragging by the top bar.
The web build must also be checked for its solid sidebar.

## Alternatives

A standard title bar would not match Signal's unified chrome. CSS backdrop blur
cannot show the desktop behind the native window. Enabling `macOSPrivateApi`
would add a redundant flag with no effect on the pinned Tauri version.
