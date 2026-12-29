---
status: approved
owner: implementer, reviewed by the integrator
created: 2026-12-29
plan: ../PLAN.md
---

# WS24: Docs that look like the app

## Problem

The app has a new look (WS21, WS22). The docs site still has the old one: a dark green first page, green buttons, grey boxes with thin lines. Its side bar has 15 folders at one level, repeats the name of a folder as its first page, and ends long folders with an unsorted rest.

## Decisions

The owner asked for docs that look like the app and for a better side bar (2026-12-29). The implementer decided the rest; the owner may change it.

| Question | Answer | Why |
| --- | --- | --- |
| Do pages move? | No. Only `meta.json` files change, so every address stays | Links from outside keep working |
| How is the side bar grouped? | Labels at the first level, and labels inside long folders | A reader sees what is for starting, building and looking up |
| First page of a folder | The row of the folder opens it. It is not listed again | "Features > Features" says nothing |
| Where do the colours come from? | `template/src/theme`, the default palette | One look, one source |
| What is ink, what is green? | Buttons and the chosen row are ink. Links and small marks are green | The same rule as the app, ADR-041 |
| Sizes | The app's corners and shapes, with the density of docs | 189 pages do not fit rows of 56 |
| New libraries | None | |

## The side bar

| Label | Folders |
| --- | --- |
| (none) | The first page |
| Start here | Getting started, Walkthrough |
| Build your app | Guides, Features, Recipes |
| How it works | Architecture, Standards, Architecture decisions |
| Backend | Local backend, Server |
| Tools | CLI, AI, Project docs, Upgrades |

Labels inside folders:

- **Features:** Screens (auth, account, onboarding, home, profile, settings, items); Look and language (theming, remote-themes, i18n, app-icons); Messages and content (notification-center, push-notifications, help-center, cms); Building blocks (dynamic-forms, file-picker, maps, webview); Security (app-lock, ssl-pinning, device-integrity); Services (feature-flags, firebase-core, crash-reporting, crashlytics); Tools (storybook, maestro, ci-github, ai-tools, ai-vendored-skills).
- **Recipes:** On the phone (biometrics, haptics, permissions, push-with-notifee, universal-links, in-app-purchases, screenshot-prevention); Data (offline-sync, websockets, openapi-codegen, redux-toolkit); Look and language (custom-fonts, hijri-calendar, i18n-selector-keys); Services (analytics, sentry, firebase-remote-config, cms-providers); Release (ota-updates, codemagic-bitrise, deploy-server).
- **Architecture:** Structure (overview, folder-structure, boundaries, data-flow, bootstrap); Look and motion (design-system, components, liquid-glass, motion, animations, keyboard); Data (http, storage); When something goes wrong (error-boundary, logger, debug-menu, frame-rate).
- **Walkthrough**, in its order: The project (scripts, tooling, git-hooks, env-files, android, ios); The app (app-start, http-and-tokens, security, i18n, theme, navigation); Checks and release (tests, release, ai-session-logs).
- **Architecture decisions:** Repository and tools (001, 004, 005, 006, 007, 008, 011, 013, 040); App (002, 003, 009, 012, 014, 015, 016, 024, 035, 036); Look (033, 037, 038, 041, 042, 044); Backend and content (010, 017, 018, 023, 025 to 032, 034, 039, 043).

## The look

- **Page:** the grey page of the app, in light and dark. The side bar and the list "On this page" lie on it without a box or a line.
- **Article:** a white sheet with the corner of a hero, 32. On a phone it fills the width.
- **Side bar row:** round ends. The chosen one is ink with white text, like the tab bar of Android. In the dark it is white with ink text.
- **Search:** a white field with the corner of a field. **Buttons:** round ends; the main one is ink. **Light and dark switch:** the segmented control of the app.
- **Code, tables, callouts:** the darker grey of the app (`surfaceVariant`) inside the sheet, with the corner of a picture, 20, and no line around them.
- **Cards** on overview pages: one group with rows, like Settings: title, text below it, an arrow at the end.
- **First page:** its top is the hero of the app, a card with the app's gradient, corner 32, on the grey page. The phone stands in it. Sections below are white cards on the page. No green bands.
- **Pictures** of the app have a thin border, because their page has the same grey.
- **Motion** stays as it is, and stays off for a person who asked for less.

## Acceptance criteria

- **AC-1** Every page is in the side bar exactly once, and no address changed. A test checks it.
- **AC-2** No folder ends with an unsorted rest: a page that no `meta.json` names makes a test fail.
- **AC-3** The colours of the site are those of the default palette. A test compares them with `template/src/theme`.
- **AC-4** Text passes 4.5:1 on what it lies on, in light and dark, also in the chosen row and in code.
- **AC-5** Everything can be used with the keyboard, and the focus is visible.
- **AC-6** Nothing is cut off or scrolls sideways at 375, 768 and 1440 wide, except code and tables inside their own box.
- **AC-7** Search, copy, the switch for light and dark, the menu on a phone and "On this page" work as before.
