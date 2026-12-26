# App lock — design

Spec: [`spec.md`](spec.md)

## Screens & navigation

- `AppLock` in the Settings stack: a switch, a text, and the time away once the lock is on. Deep link: `settings/app-lock`.
- The lock screen is no route. `AppLock` in `App.tsx` draws it over everything, also over an open dialog: `FullWindowOverlay` on iOS, `Modal` on Android. The navigator below keeps its place.

## Data/API

No request. `personCheck` saves a keychain entry with `BIOMETRY_ANY_OR_DEVICE_PASSCODE`. The phone asks who is there before it lets the app read it. The entry holds no secret, and it is never the entry of the session tokens.

## State

`appLock.store` decides and nothing else does. `load` runs in the start step `app-lock`, after the session and before the first screen. A failure there stops the start, because opening without the lock would be wrong.

- The native module draws a cover of its own when something else is in front. On Android the list of open apps does not pause the app, so `MainActivity` reports `onTopResumedActivityChanged`.
- `leave` covers the app and `comeBack(ms)` lifts the cover or locks. The time comes from a clock that the date in the phone's settings does not change.
- The phone's question can be a screen of its own on old Android phones. `isAsking` keeps it from counting as leaving. Being away for more than a minute counts all the same.
- An unknown stored value counts as "right away". It never means "off".

## Flags

None.

## i18n namespaces

`app-lock`.

## a11y

The lock screen is a modal for screen readers, so nothing behind it can be read. The keyboard closes when the cover shows. The message about a missing screen lock is announced.

## Edge cases

- The user cancels: the app stays locked and Unlock is ready at once.
- The screen lock of the phone is removed: Android and iOS delete the entry. The app stays locked and offers Log out.
- The user signs out, the session ends or the account is deleted: the setting and the entry go.
- A message about a new version waits until the app is open.
