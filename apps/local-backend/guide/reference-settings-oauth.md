---
title: OAuth sign-in mock
summary: Test Sign in with Google, Apple or GitHub style flows against this backend's app users.
screen: [settings]
keywords: [oauth, openid, oidc, sign in, google, apple, github, pkce, client, redirect]
level: advanced
questions: [How do I test OAuth sign-in?]
---
# OAuth sign-in mock

The OAuth sign-in mock section in Settings makes the backend act as an OAuth 2.0 and OpenID Connect provider. Your app signs in with the authorization code flow with PKCE, as one of this backend's app users, and gets this backend's own tokens.

1. Turn on Enable the OAuth mock.
2. In Look like, pick Google, Apple, GitHub or Generic. It picks the claim names of the ID token and userinfo.
3. Choose Add client. Fill in Client id and Redirect URIs, one per line. A redirect must match exactly.
4. Choose Save OAuth settings.

After a client is saved, choose Make a client secret for it if your app needs one. The secret shows once. Remove the secret of a client takes it away again. PKCE with S256 is always required.

Addresses to paste into your app lists the Issuer, Authorization endpoint, Token endpoint, Userinfo endpoint, JWKS and Discovery addresses, each with a copy button. When a client exists, a react-native-app-auth snippet shows its setup.

The sign-in page lists this backend's app users: pick one, or Deny. Add users in the Users tab. The mock never calls Google, Apple or GitHub.
