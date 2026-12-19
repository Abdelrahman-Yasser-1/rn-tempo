---
title: Built-in routes and their bodies
summary: What sign-in, register, OTP and user routes expect in the request body, and the example each one sends.
screen: [endpoints]
keywords: [auth, login, register, refresh, otp, forgot password, users, body, schema, example, docs, openapi]
level: advanced
questions: [What does the login route need in its body?, Where is the example body for sign-in?]
---
# Built-in routes and their bodies

Routes of type `auth` and `users` check their own request body. Each one publishes the same rules in `/__docs`, in the OpenAPI export and through `GET /__admin/endpoints/<route id>/request`, with an example that works.

- Login needs `username` and `password`. The example is the first user in `auth.seedUsers`.
- Refresh needs `refreshToken`, from the login answer.
- Register needs `username` and `password`.
- Forgot password needs `email`. OTP verify needs `target` and `code`, and its example uses the backend's `otpCode`. OTP resend needs `target`.
- Add user needs `username`. Update me and update user need nothing, and send only the fields that change.
- A GraphQL route needs `query`.

Without seed users the example is a made-up `username` and `password`. A wrong body answers 400 and names the field.

In Mocks, the Request tab lists these rules and the example. Try it fills the example body, so Send works at once.
