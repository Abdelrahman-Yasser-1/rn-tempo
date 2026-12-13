---
title: Push notifications
summary: Save FCM or APNs credentials and send one test push to a real device token.
screen: [settings, traffic]
keywords: [push, notification, fcm, firebase, apns, device token, p8, service account]
level: advanced
questions: [How do I send a test push notification?]
---
# Push notifications

Push and webhooks in Settings sends a test push to a real device token through Firebase or Apple. Endpoints do not send pushes.

Set up a provider first:

- **APNs**: choose Add APNs key, paste the .p8 key, fill in Key id, Team id and Bundle id, and choose Save APNs key.
- **Firebase Cloud Messaging**: choose Add service account, paste the Service account JSON and choose Save service account.

A key saves at once, not through the save bar. It is kept in `.data/secrets.json` in the backend's folder, never exported and never shown again. The row only shows the key, team and bundle ids, or the Firebase project. Replace swaps it, and Remove takes it away after you confirm.

Under Send a test push, pick the Platform, paste the Device token from your app, and fill in Title, Body and Data (JSON) as needed. Leave Title and Body empty for a silent data push. For APNs, keep Sandbox (development builds) on for a development build. Choose Send test push.

The result shows whether the provider accepted it, with its status and reason. Push history lists each test with its time, platform, token and result. A provider that accepted the push has not always delivered it to the device.

Send to app, in Traffic, also sends this push, a test event to a saved webhook, or a message to a WebSocket or server-events endpoint.
