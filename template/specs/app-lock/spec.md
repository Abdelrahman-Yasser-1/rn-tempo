---
status: implemented
owner: rn-tempo
created: 2026-12-26
sources: src/app/bootstrap, src/services/app-privacy, src/services/secure-storage
---

# App lock

## Problem

People hand their phone to a friend or a child, or leave it open on a table. Whoever holds it can read everything in an app that stays signed in.

## User stories

- As a signed-in user, I want the app to ask for my face, finger or code, so that nobody else opens it on my unlocked phone.
- As a user who changes apps often, I want to choose how long I can be away, so that it does not ask every time.

## Acceptance criteria

- **AC-1** Given the lock is off, when the user turns it on and the phone confirms them, then it is on. When they cancel it stays off, and on a phone without a screen lock a message says what to set up first.
- **AC-2** Given the lock is on, when the app starts, then the lock screen covers it and the phone asks at once. After the check the app opens. After a cancel it stays locked, and Unlock asks again.
- **AC-3** Given the lock is on, when the user comes back after the chosen time (right away, 1, 5 or 15 minutes), then the app is locked and asks. Before that time it opens without a question.
- **AC-4** Given the lock is on, when the user leaves the app, then its content is covered, and the list of open apps shows none of it.
- **AC-5** Given the phone's screen lock was removed or its entry is gone, when the app is locked, then it stays locked, says why, and logging out works.
- **AC-6** Given the lock is on, when the user turns it off, then the phone asks first. Signing out turns it off without a question.

## Out of scope

- A code of the app's own.
- Encrypting what the app stores. The lock is a door in front of the screens.
- Locking single screens. For one secret, see the recipe "Biometric unlock".

## Open questions

-
