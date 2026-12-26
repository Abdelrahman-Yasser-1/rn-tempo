---
status: implemented
owner: rn-tempo
created: 2026-12-26
sources: src/features/notifications, src/app/bootstrap, src/navigation, src/services/toast
---

# Notification center

## Problem

A team wants to tell people something in the app: news for everybody, or a note about one account. Without a list, a person who missed the moment never finds it again.

## User stories

- As a user, I want to see what the team sent me, with what is new clearly marked, so that I miss nothing.
- As a user, I want to go straight to what a message is about, so that I do not have to search for it.
- As a user, I want to clear away what I do not need, and take that back when my finger slipped.
- As a user, I want to stop the news without losing messages about my account.

## Acceptance criteria

- **AC-1** Given there are messages, when the user opens the list, then the newest is on top and older ones load at the end of the list. A message that arrives in the meantime makes no row appear twice. Pulling down loads the list and the unread number again.
- **AC-2** Given a row, then it shows the whole text and the time in words of the app's language. An unread row has a dot and a bold title, and a screen reader says "Unread" first.
- **AC-3** Given an unread row, when the user presses it, then it is read at once. When the app knows the link of the message, its screen opens. When the server refuses, the row is unread again.
- **AC-4** Given unread messages, when the user presses "Mark all as read", then all are read and the number is 0 at once. When the server refuses, both go back and a message says so.
- **AC-5** Given a row, when the user removes it, then the row and its unread number go at once, and a message offers Undo. The server hears about it only when Undo is gone. When the server refuses, the row comes back and a message says so.
- **AC-6** Given a row, when the user pushes it to the side (to the left, in Arabic to the right), then it follows the finger. Far or fast enough, it is removed. Otherwise it goes back. A screen reader has an action for the same.
- **AC-7** Given the user is on Home, then the bell shows how many messages are unread, `99+` above 99 and nothing at 0. A screen reader hears the number. It is asked again when the user returns to Home or to the app.
- **AC-8** Given there is nothing to show, the load failed or the phone is offline, then the screen says which of these it is.
- **AC-9** Given the user is in Settings, when they open "Notification topics", then they can turn news off and on, and the screen says that messages about the account always arrive.
- **AC-10** Given somebody signs out, then nothing they read or removed shows for the next person, and no Undo is left.

## Out of scope

- Messages that make the phone ring. That is the `push-notifications` module.
- A conversation. A person writes to the team from the contact form.
- A number on the icon of the app.

## Open questions

-
