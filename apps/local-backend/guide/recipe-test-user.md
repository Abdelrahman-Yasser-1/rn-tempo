---
title: Log in as a test user
summary: Add a test account to the backend and sign in with it from Requests or your app.
screen: [requests, endpoints]
keywords: [login, sign-in, auth, user, account, token, bearer, seed, recipe]
level: testing
questions: [How do I log in as a test user?, How do I add a test account?]
---
# Log in as a test user

1. Make sure the backend has sign-in endpoints. Mobile app includes `emilys` / `emilyspass`; Shop demo includes `sam` / `sampass`. Otherwise, in Mocks choose Add endpoint, Sign-in, then Log in (`POST /auth/login`).
2. Add accounts through `auth.seedUsers` in `backend.json`, with `username`, `password` and optional profile fields. Saving creates users not previously seeded; passwords are hashed.
3. In Requests, send `POST {{baseUrl}}/auth/login` with a JSON body: `{ "username": "sam", "password": "sampass" }`.
4. The answer includes the user, `accessToken` and `refreshToken`. Under Tests, extract `accessToken` into a variable named `token`. See Chain requests with variables.
5. For endpoints marked Needs sign-in, choose Authorization → Bearer and enter `{{token}}`. Your app uses the same login and bearer header. Missing or invalid tokens return 401.

New presets except Mobile app require bearer sign-in for CRUD writes: POST, PUT, PATCH and DELETE. CRUD starter and Products need a login endpoint and app user first. Shop demo's saved collection signs in before Place an order; cart quotes remain open. Existing backends keep their auth settings.

Login intentionally returns **400 Invalid credentials** for bad usernames or passwords, preserving DummyJSON compatibility. Clients should treat 400 from login as bad credentials and allow another attempt.

For an HttpOnly cookie instead, change Sign-in mode in Settings.
