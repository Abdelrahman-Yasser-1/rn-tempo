# The portal's website (phase G)

**Goal:** the team uses the API of phase F in a browser: sign-in, overview, users, app settings, flags, admins and the audit log. English and Arabic.

**Spec:** `spec.md`, "Portal" and AC-B-6, AC-B-7, AC-B-11. Access and roles: `plan-portal-access.md`.

## Decisions

- **One address.** The website and `/api` share an origin: Vite's proxy in development, Caddy in containers. The cookie needs no exception, and `TRUST_PROXY` is the same for both ways in.
- **The contract is imported, not copied.** `api/src/contract` may import only Zod and itself (lint rule), so no server code reaches the browser.
- **The API is the only judge of input.** The website turns the names of refused fields into its own words. It never shows the API's English texts.
- **Colours come from the app.** `tokens.css` is made from the app's theme. A test keeps both equal in this repository. In a project they may differ.
- **Look:** quiet pages with real tables. The one special element is the release line on the settings page: which versions open, and which must update.
- **Tests use the real API** in the same process, not a fake one.

## Tasks

- [x] 1. Split the contract from the server's code; lint rule
- [x] 2. Workspace, theme, languages, API client, shared parts
- [x] 3. Sign-in, invite with QR code, menu by role
- [x] 4. Image, Caddy, Compose, smoke test, workflows
- [x] 5. Overview and audit log
- [x] 6. Users
- [x] 7. App settings with the release line, and flags
- [x] 8. Admins and invites
- [x] 9. One test per role; accessibility check of every page
- [x] 10. A look in a real browser: both languages, light and dark, narrow
- [x] 11. Docs, `VERSIONS.md`, spec
