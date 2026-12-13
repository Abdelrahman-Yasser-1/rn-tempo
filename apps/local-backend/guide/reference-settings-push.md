---
title: Push notifications
summary: Save FCM or APNs credentials and send one test push to a real device token.
screen: [settings, traffic]
keywords: [push, notification, fcm, firebase, apns, device token, p8, service account]
level: advanced
questions: [How do I send a test push notification?]
---
# Push notifications

The Push notifications section in Settings sends a test push to a real device token through Firebase or Apple. Endpoints do not send pushes.

Set up a provider first:

- **FCM (Android and iOS via Firebase)**: paste the Service account JSON and choose Save service account.
- **APNs (iOS)**: paste the .p8 key, fill in Key id, Team id and Bundle id, and choose Save APNs key.

Credentials are kept in `.data/secrets.json` in the backend's folder. They are never exported and never shown again. The section only says Configured, with the project or key id. Delete FCM credentials and Delete APNs credentials remove them.

Under Send a test, pick the Platform, paste the Device token from your app, and fill in Title, Body and Data (JSON) as needed. Leave Title and Body empty for a silent data push. For APNs, keep Sandbox (development builds) on for a development build. Choose Send test.

The result shows whether the provider accepted it, with its status and reason. History lists each test with its time, platform, token and result. A provider that accepted the push has not always delivered it to the device.

Send to app, in Traffic, sends the same push from its Push tab, a test event to a saved webhook, or a message to whoever is connected to a WebSocket or server-events endpoint. What you send lists beside the form with the response from the target; Again sends it once more.
