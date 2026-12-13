---
title: Quick start for React Native and Expo
summary: Use the right address for the iOS simulator, the Android emulator or a phone.
screen: [connect]
keywords: [react native, expo, ios, android, simulator, emulator, phone, snippet, quick start]
level: basics
questions: [How do I call my backend from React Native?, How do I reach my backend from Expo on a phone?]
---
# Connect a React Native or Expo app

Start the backend and choose Connect in the toolbar. On the Your app tab, find Snippet and set Framework to React Native / Expo. Then set Runs on to where your app runs. The address changes with it:

- **iOS Simulator** uses `localhost`.
- **Android emulator** uses `10.0.2.2`, the emulator's name for this computer. `localhost` there means the emulator itself.
- **Phone on Wi-Fi** uses this computer's network address. The phone must be on the same Wi-Fi. Scan the QR code on the Your app tab to open the address on the phone first.

For Expo, copy the line into `.env` as `EXPO_PUBLIC_API_URL`, then restart the bundler so it picks it up. For bare React Native, the second block falls back to the address itself.

With HTTPS, each device must trust the local CA. On Android, the app also needs a network security config that allows user certificates, which is usually only set for debug builds. The Devices tab and the Trust HTTPS on a device page cover this.

To check it worked, run the app and open Traffic. The request shows at the top. If nothing arrives, check Runs on matches your device.
