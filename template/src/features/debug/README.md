# Debug

## Purpose

The developer tools: the debug menu, the network log, the frame rate over the app, and the shake gesture that opens the menu. They work in non-production builds only.

## Public API

Everything `index.ts` exports. `yarn lint:readmes` fails when this list and the barrel differ, so update both together.

- `DebugMenuScreen`: The menu, with one section per tool.
- `FrameRateMonitor`: The frame rate of the UI thread and the JS thread, over every screen; `AppProviders` renders it, the menu switches it on.
- `NetworkLogScreen`: The requests the app made, in the app theme.
- `useShakeToOpenDebugMenu`: Opens the menu when the device is shaken; `App.tsx` calls it once.

## Screens and routes

Routes `DebugMenu` and `NetworkLog` of the root stack (`RootStackParamList`).

## Data

No requests of its own. The logger itself starts in `src/app/bootstrap`, because it must run before the first request.

`components/ApiSourceControls` (choose the API source and the Mockrain URL) is not exported on purpose. `DebugMenuScreen` loads it through a `require` inside `if (__DEV__ && !isProd)`, so release bundles never contain it. `yarn verify:bundle` checks that.

## Spec

No spec of its own. How it works: `docs/content/docs/architecture/debug-menu.mdx` in the RN-TEMPO repository.
