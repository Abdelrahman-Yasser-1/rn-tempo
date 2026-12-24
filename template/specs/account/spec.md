---
status: implemented
owner: rn-tempo
created: 2026-12-24
---

# Account

## Problem

People can create an account but not look after it. They cannot change a password that somebody else may know, and they cannot leave. Both stores refuse an app that creates accounts and has no way to delete them.

## User stories

- As a signed-in user, I want to change my password, so that nobody who knew the old one gets in.
- As a user who is done with the app, I want to delete my account, so that nothing of me stays behind.

## Acceptance criteria

- **AC-1** Given the right current password and a new one typed twice, when saved, then the user stays signed in with new tokens, a success toast shows and the screen closes.
- **AC-2** Given a wrong current password, when saved, then its field says so, and the password and the session stay as they are.
- **AC-3** Given a typed password on DeleteAccount, when Delete account is pressed, then a dialog asks first and nothing is sent yet.
- **AC-4** Given the dialog, when the user confirms, then the account is deleted, the user is signed out and a toast says so.
- **AC-5** Given a wrong password, when the user confirms, then the field says so and the user stays signed in.

## Out of scope

- Changing the username.
- A copy of the user's data before the account goes.
- A time to change one's mind: the account is gone at once.

## Open questions

-
