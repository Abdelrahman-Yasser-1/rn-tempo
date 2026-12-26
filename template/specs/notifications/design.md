# Notification center — design

Spec: [`spec.md`](spec.md)

## Screens & navigation

- `Notifications` in the Home stack, from a bell in Home's header. Deep link: `notifications`.
- `NotificationSettings` in the Settings stack, from the row "Notification topics". Deep link: `settings/notifications`.
- The row is not called "Notifications", because the push module has a switch of that name. That switch is for this phone. The topics belong to the account.
- A message shows its whole text in the list. There is no other screen that could show the rest.

## Data/API

| Request                                                        | Use                                                   |
| -------------------------------------------------------------- | ----------------------------------------------------- |
| `GET /notifications?before=&limit=`                            | One page. `next` is the `before` of the page after it |
| `GET /notifications/unread-count`                              | The number on the bell                                |
| `POST /notifications/:id/read`, `POST /notifications/read-all` | Reading                                               |
| `DELETE /notifications/:id`                                    | Removing                                              |
| `GET` and `PUT /notifications/settings`                        | The switch for news                                   |

The server answers in the language of the app, so the language is a part of the list's query key.

## State

**What the person did is kept apart from the pages.** `changes.store` holds the ids that were read, everything up to an id that was read, and the ids that were removed. The screen shows the cached pages with these changes on top. The other way is to change the cached pages. A page that is loading at that moment would then write the old rows back. Here, going back means forgetting one id.

**The unread number** is a query of its own, because it also counts what is not loaded. The cached number goes down when a change is sent. It goes back up when the server refuses, and is asked again after the last change. A row that waits for the end of Undo is subtracted without touching the cache.

**Undo: nothing is sent until it is gone.** The server has no way to bring a message back. With a removal that is sent at once, Undo would be a promise that the app cannot keep. So the request leaves after the toast (6 seconds), when another toast takes its place, or when the app goes to the background. When the phone kills the app in front of the user within those seconds, the message is still there the next time. That is the safe side.

**Signing out** empties the store and takes the toast away. A removal that was waiting is not sent, because the session it belongs to is gone. A late answer changes nothing.

**Links** must be a path of this app. The start step `notification-links` hands in the check that the push module uses too. Until then no link opens. An unknown link is not an error: the row is just read.

## Flags

None.

## i18n namespaces

`notifications`.

## a11y

- A row is one element: "Unread", title, text and time as sentences. It is a button only while a press does something.
- "Remove" is an accessibility action of each row, because a screen reader uses the swipe itself.
- After that action Undo stays for 20 seconds, because finding a button by ear takes longer than seeing it.
- With Reduce Motion a row still follows the finger, but it does not slide out or back.
- "Mark all as read" stays in its place when there is nothing to read, so the list does not jump. It wraps under the number with extra large text.

## Edge cases

- **A new message while page 1 is shown:** pages follow the id, so no row moves to another page.
- **Most rows of a page are removed:** the list is too short to scroll, so the next page comes by itself.
- **The last row is removed:** the empty state shows. With Undo the row comes back.
- **The list uses a view again for another row:** the row's position is set before the next frame.
- **The team took a message back:** removing it counts as done. Reading it makes the row disappear.
- **A single read is refused:** it goes back without a message, because the person wanted to open it and not to mark it.
- **The phone's clock is behind:** a message is never "in 5 minutes".
