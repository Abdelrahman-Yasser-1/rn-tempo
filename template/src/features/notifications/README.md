# Notifications

## Purpose

What the team sent to this person or to everybody: a list, the unread number, and a switch for news. Part of the optional `notification-center` module.

## Public API

Everything `index.ts` exports. `yarn lint:readmes` fails when this list and the barrel differ, so update both together.

- `Notification`: Type of a notification.

## Data

Requests in `api/notifications.api.ts`, with the shapes of the server in `server/api/src/contract/notifications.ts`. Pages follow the id of the last row (`before`), so a message that arrives or leaves moves no page. The unread number is asked again each time the app comes back.

What the person reads or removes is in `store/changes.store.ts`, on top of the cached pages. A page that loads at the same moment therefore cannot undo it. Signing out empties it.
