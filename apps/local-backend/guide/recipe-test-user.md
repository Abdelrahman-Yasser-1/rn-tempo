---
title: Log in as a test user
summary: Add a test account to the backend and sign in with it from Requests or your app.
screen: [requests, endpoints]
keywords: [login, sign-in, auth, user, account, token, bearer, seed, recipe]
level: testing
questions: [How do I log in as a test user?, How do I add a test account?]
---
# Log in as a test user

1. Make sure the backend has sign-in endpoints. Backends made with the Mobile app or Shop API demo preset already do, and their test users are `emilys` / `emilyspass` and `sam` / `sampass`. Otherwise open Mocks, choose Add endpoint, pick Sign-in under What should it do? and the Log in step, which answers `POST /auth/login`.
2. To add your own account, put it in `auth.seedUsers` in `backend.json`, with a `username`, a `password` and, if you like, an `email` and names. When the file is saved, the backend creates any seeded user it has not made before. The password is stored hashed.
3. Open Requests and send `POST {{baseUrl}}/auth/login` with a JSON Body such as `{ "username": "sam", "password": "sampass" }`.
4. The answer holds the user, an `accessToken` and a `refreshToken`. Under Tests, add a variable named `token` that reads the JSON value `accessToken`, so later requests can use it. The Chain requests with variables page shows how.
5. On a request to an endpoint marked Needs sign-in, choose Authorization, pick Bearer and type `{{token}}` as the Token. Without it, the endpoint answers 401.
6. Your app signs in the same way, with the same login call.

The app has no screen that lists app users yet. To use an HttpOnly cookie instead of tokens, change Sign-in mode under Faults, CORS and sessions in Settings.

New presets except Mobile app require bearer sign-in for CRUD writes (POST, PUT, PATCH and DELETE), so sign in first. Shop demo's saved collection signs in before Place an order. Existing backends keep their auth settings.

A wrong username or password answers **400 Invalid credentials**, not 401. This matches DummyJSON, which the Mobile app preset mirrors, so existing clients keep working. Treat a 400 from login as bad credentials and let the user try again.
