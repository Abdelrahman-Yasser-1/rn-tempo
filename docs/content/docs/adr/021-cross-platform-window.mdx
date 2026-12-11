---
title: "ADR-021: One opaque window, three chromes"
description: "The same window on macOS, Windows and Linux, with no window effect and no private API"
---

- **Status:** accepted · 2026-12-11
- **Task:** T17.C13 (amendment 64)
- **Supersedes:** [ADR-020](020-native-mac-window.mdx)

## Context

Amendment 64 ships 1.0 on macOS, Windows and Linux and makes the window opaque on all three. ADR-020 drew a Mac-only
window: a transparent page with the macOS `sidebar` material showing the desktop through the sidebar. That effect does
nothing on Windows or Linux, and the amendment asks for no macOS-only window effect in the shared layout.

## Decision

`tauri.conf.json` holds the shared window: label, title, size, the 800 by 600 minimum and `decorations: true`. It sets
no `transparent`, no `windowEffects` and no `macOSPrivateApi`. Windows and Linux use it as it is, so they keep the
system's own title bar and window buttons.

`tauri.macos.conf.json` adds the macOS chrome: the `Overlay` title bar with `hiddenTitle` and the traffic lights at
18,20. Tauri merges a platform file by JSON Merge Patch, which replaces the `windows` array whole, so this file repeats
every shared field. A test checks that it differs from the shared window only by those three keys, and the brand
script patches its title with the shared one.

At startup the app reads the OS from the webview's platform string and sets `data-os` to `macos`, `windows` or
`linux` beside `data-platform`. The web build sets no OS. Every surface is opaque. Only the macOS chrome reserves 78px
for the traffic lights, in the sidebar strip and in the toolbar when the sidebar is hidden. The toolbar and the sidebar
strip carry `data-tauri-drag-region` on every OS, using the existing `core:window:allow-start-dragging` permission.

## Consequences

- Any translucency the design wants is drawn inside the window with tokens, never by the OS.
- A test renders Home and the four places at each chrome and checks that the toolbar drags the window.
- Agents cannot capture the native window. The owner confirms the three title bars by running the app on each OS;
  the CI per OS in T17.K2b will build all three.

## Alternatives

Keeping the material only on macOS would still put a macOS-only effect in the window contract and leave the Mac
build looking different from the others. A frameless window with drawn buttons on Windows and Linux would copy the
system's controls badly and needs more permissions; the system title bar is the honest default.
