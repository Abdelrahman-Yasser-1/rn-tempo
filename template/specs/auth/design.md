# Auth — design

Spec: [`spec.md`](spec.md)

## Screens & navigation

Signed-out stack (`AuthStackParamList`): `Login`, `Register`, `ForgotPassword`,
`Otp { target, purpose: 'register' | 'reset-password' }`, `ResetPassword { email, code }`. Login
links to Register and ForgotPassword. Register and ForgotPassword navigate to Otp. A right code
resets the stack to Login (`register`) or opens ResetPassword (`reset-password`), which resets the
stack to Login after saving. ResetPassword has no deep link: its params hold the code. Signing in
flips the session gate and the navigator switches to Main (Home).

## Data/API

Every call goes through `request(config, ZodSchema)`.

- `POST /auth/login` `{username, password, expiresInMins: 60}` → user + `accessToken`, `refreshToken`.
- `POST /auth/logout` `{refreshToken}` → `{success}`. Sent with the old tokens after the app has let
  go of them. Nothing waits for the answer.
- `GET /auth/me` → `User`. Query key `authKeys.me()`; `useMeQuery` syncs the result into the auth store.
- `POST /users/add` (register) → created user. A username or an email that is taken is 422 from the server and 409 from
  the local backend, both with the name of the field. `isFieldRefused(error, field)` reads it.
- `POST /auth/forgot-password` `{email}`, `POST /auth/otp/verify` `{target, code, purpose}`,
  `POST /auth/otp/resend` → `{success, retryAfterSec}`.
- `POST /auth/reset-password` `{email, code, password}` → `{success}`. `false` means that the code
  no longer works. The server checks the code again, so checking it on Otp does not use it up.

The local backend (Mockrain, `backend/`) stores new accounts and accepts the code `123456`. It cannot set a password
without the old one, so there the reset only answers. The server in `server/` does all of it.

## State

Session state lives in `useAuthStore` (not persisted; tokens only in the secure token store).
Server state is TanStack Query. Logout calls `signOut()`, which clears tokens and the query cache,
and then tells the server. A failed refresh (401) signs the user out via the HTTP layer; the server
already knows, so it is not told again.

The terms and the privacy policy open in the browser. Their addresses are `TERMS_URL` and
`PRIVACY_POLICY_URL` in the env file.

## Flags

None.

## i18n namespaces

`auth` (login, register, forgotPassword, otp, resetPassword), `common` (`legal`), `validation`
(`password.mismatch`), `errors`.

## a11y

Fields have labels; the inline login error uses `accessibilityRole="alert"` with a polite live
region. Headings use the header role. Resend announces its disabled state and remaining seconds.
Logical start/end layout keeps RTL correct.

## Analytics

None in the template.

## Risks

- The local backend accepts one code, `123456`, and keeps the old password after a reset. Only the
  server in `server/` proves these flows for real.
