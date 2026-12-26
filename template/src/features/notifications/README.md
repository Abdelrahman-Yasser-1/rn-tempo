# Notifications

## Purpose

What the team sent to this person or to everybody: a list, the unread number, and a switch for news. Part of the optional `notification-center` module.

## Public API

Everything `index.ts` exports. `yarn lint:readmes` fails when this list and the barrel differ, so update both together.

- `NotificationsScreen`: The list: read one or all, open what a message is about, swipe one away with Undo.
- `NotificationSettingsScreen`: The switch for news.
- `NotificationTopicsRow`: Row of the settings screen that opens `NotificationSettingsScreen`.
- `useNotificationsAction`: The bell with the unread number, for the header of a screen in the Home tab.
- `Notification`: Type of a notification.
- `setNotificationPathCheck`: Tells which paths of the app a notification may open. The start step `notification-links` calls it.
- `getLinkPath`: The path that a notification opens, or `null` when the app does not know it.

## Data

Requests in `api/notifications.api.ts`, with the shapes of the server in `server/api/src/contract/notifications.ts`. Pages follow the id of the last row (`before`), so a message that arrives or leaves moves no page. The unread number is asked again each time the app comes back.

What the person reads or removes is in `store/changes.store.ts`, on top of the cached pages. A page that loads at the same moment therefore cannot undo it. Signing out empties it.

## Removing one

A row is removed with a swipe, or with the action "Remove" of a screen reader. The server cannot bring a message back, so it hears about a removal only when Undo is gone: after 6 seconds (20 after the action of a screen reader), when another toast takes its place, or when the app goes to the background. `components/SwipeAway` moves the row on the UI thread and needs nothing from this feature.

## Specs

`specs/notifications/`
