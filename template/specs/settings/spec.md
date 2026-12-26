---
status: implemented
owner: rn-tempo
created: 2026-11-02
sources: src/app/providers
---

# Settings

## Problem

Users need one place to change language and theme, see build details and sign out.

## User stories

- As a user, I want to pick my language, so that the app speaks it.
- As a user, I want to choose light, dark or system theme.
- As a developer, I want a hidden debug menu in non-prod builds.
- As a user, I want to log out safely, with a confirmation.
- As a user, I want to know about a new version, and to tell others about the app.
- As a user, I want to read the privacy policy and the terms, and to reach support.

## Acceptance criteria

- **AC-1** Given Settings, when it opens, then Language, Theme, Change password, Delete account, Help (with the `help-center` module), Contact support, Privacy policy, Terms of service, About and Log out rows are shown.
- **AC-2** Given the Language screen, when a different language is picked, then a confirm dialog shows and confirming applies it.
- **AC-3** Given the Theme screen, when System, Light or Dark is picked, then the preference applies immediately.
- **AC-4** Given About in a non-prod build, when the version label is tapped 5 times within 3 s, then DebugMenu opens.
- **AC-5** Given Log out, when confirmed in the dialog, then the user is signed out.
- **AC-6** Given Settings, when Privacy policy or Terms of service is pressed, then the page opens in the browser.
- **AC-7** Given Settings, when Contact support is pressed, then the contact form opens. Without the `help-center` module the mail app opens a message to the support address whose subject names the app's version.
- **AC-8** Given Settings, when it opens, then the rows are in named groups: preferences, account and privacy, help and about.
- **AC-9** Given Settings, when it opens, then the person's name and email are on top, and pressing them opens the profile.
- **AC-10** Given the app has a page in this phone's store, then Settings can share it and open it; without a page both rows are gone.
- **AC-11** Given a newer version in the store, when a signed-in person opens the app, then a message says so once for that version, with Update and Later.

## Out of scope

- Notification preferences.
- What the account rows open: see the `account` spec.

## Open questions

-
