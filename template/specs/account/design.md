# Account — design

Spec: [`spec.md`](spec.md)

## Screens & navigation

`ChangePassword` and `DeleteAccount` are in the Settings stack, opened from their rows in Settings. Deep links: `settings/change-password` and `settings/delete-account`.

## Data/API

- `POST /auth/change-password` `{currentPassword, password}` → `{accessToken, refreshToken}`. The server ends every session of the person and opens a new one, so the answer replaces the stored tokens.
- `POST /auth/delete-account` `{password}` → `{success: true}`.
- A wrong password is 422 from the server and 400 from the local backend, both with the name of the field. `isFieldRefused(error, field)` reads it. It is never 401, because the HTTP client treats 401 as an ended session.

The local backend really changes the password. It only answers `delete-account`: the account stays there.

## State

Both mutations do their work in `api/mutations.ts`, not in the screen: new tokens must be stored and a deleted account must sign out, also when the person has left the screen. Deleting calls `signOut()` and not `useLogout()`, because the session ended with the account.

## Flags

None.

## i18n namespaces

`account` (changePassword, deleteAccount), `validation` (`password.wrong`, `password.required`, `password.mismatch`), `errors`.

## a11y

Fields have labels, and a wrong password is announced at its field. The delete button has the danger variant and its text says what it does. The dialog keeps screen readers inside it.

## Analytics

None.

## Risks

- A request that runs while the password changes gets 401 and starts a refresh with the old token. The HTTP client compares the stored token after the refresh and uses the new one.
