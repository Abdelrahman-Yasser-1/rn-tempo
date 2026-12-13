---
title: OAuth sign-in mock
summary: Test Sign in with Google, Apple or GitHub style flows against this backend's app users.
screen: [settings]
keywords: [oauth, openid, oidc, sign in, google, apple, github, pkce, client, redirect]
level: advanced
questions: [How do I test OAuth sign-in?]
---
# OAuth sign-in mock

Sign-in and OAuth in Settings makes the backend act as an OAuth 2.0 and OpenID Connect provider. Your app signs in with the authorization code flow with PKCE, as one of this backend's app users, and gets this backend's own tokens.

1. Turn on OAuth mock.
2. In Look like, pick Google, Apple, GitHub or Generic. It picks the claim names of the ID token and userinfo.
3. Choose Add client. Fill in Client id and a redirect URI; Add redirect URI adds another. A redirect must match exactly.
4. Choose Save in the save bar. The mock, its clients and the token lifetimes save together.

After a client is saved, choose Make a client secret for it if your app needs one. The secret shows once. Making a new secret or removing it asks first, because the old one stops working. PKCE with S256 is always required.

Addresses to paste lists the Issuer, Authorization endpoint, Token endpoint, Userinfo endpoint, JWKS and Discovery addresses, each with a copy button. When a client exists, a react-native-app-auth config shows its setup.

The sign-in page lists this backend's app users: pick one, or Deny. The mock never calls Google, Apple or GitHub.
