---
title: Quick start for Flutter
summary: Call your backend from a Flutter app on a simulator, an emulator or a phone.
screen: [connect]
keywords: [flutter, dart, http, android, ios, emulator, cleartext, snippet, quick start]
level: basics
questions: [How do I call my backend from Flutter?]
---
# Connect a Flutter app

Start the backend and choose Connect in the toolbar. On the Your app tab, find Snippet and set Framework to Flutter. Set Runs on to where the app runs:

- **iOS Simulator** uses `localhost`.
- **Android emulator** uses `10.0.2.2`, which reaches this computer.
- **Phone on Wi-Fi** uses this computer's network address. The phone must be on the same Wi-Fi.

Copy the Dart block. It uses `package:http`, so add the `http` package to `pubspec.yaml` and import `dart:convert` for `jsonDecode`.

Two Flutter gotchas:

- Android blocks plain HTTP by default. With an `http://` address, allow cleartext traffic for that host in your Android network security config. With HTTPS, the app trusts a CA you installed only if its network security config allows user certificates.
- Release builds on Android need the `INTERNET` permission in the main `AndroidManifest.xml`. Debug builds add it for you.

On iOS, plain HTTP needs an App Transport Security exception, as in the Swift quick start. For HTTPS on any device, see the Trust HTTPS on a device page.

To check it worked, run the app and open Traffic. Your request shows at the top with its status.
