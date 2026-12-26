# App lock

## Purpose

Asks for a face, a fingerprint or the phone's code before the app opens, and hides the app in the list of open apps. Part of the optional `app-lock` module.

## Public API

Everything `index.ts` exports. `yarn lint:readmes` fails when this list and the barrel differ, so update both together.

- `AppLock`: The cover and the lock screen. `App.tsx` mounts it once, beside the navigator.
- `AppLockRow`: Row of Settings that says whether the lock is on and opens its screen.
- `AppLockScreen`: Turns the lock on and off and sets the time away.
- `useAppLockStore`: When the app locks. The start step calls `load`, and `UpdateNotice` waits while `isLocked`.

## Screens and routes

Route `AppLock` of the Settings stack (`SettingsStackParamList`), deep link `settings/app-lock`.

## Data

No request to a server. The time away is in MMKV (`app.lock-after`). The keychain entry `personCheck` holds no secret: the phone asks who is there before it lets the app read it. `services/app-privacy` tells when the app is left and hides its content.

## Spec

[`specs/app-lock/spec.md`](../../../specs/app-lock/spec.md), with its [design](../../../specs/app-lock/design.md) and [tasks](../../../specs/app-lock/tasks.md).
