---
title: Quick start for Kotlin
summary: Call your backend from an Android app and use 10.0.2.2 on the emulator.
screen: [connect]
keywords: [kotlin, android, okhttp, retrofit, emulator, cleartext, 10.0.2.2, snippet, quick start]
level: basics
questions: [How do I call my backend from Android?, How do I allow cleartext HTTP on Android?]
---
# Connect a Kotlin app

Start the backend and choose Connect in the toolbar. On the Your app tab, find Snippet and set Framework to Kotlin. Runs on starts at Android emulator, which uses `10.0.2.2`. That is how the emulator reaches this computer; `localhost` there means the emulator itself. For a real phone, pick Phone on Wi-Fi and keep the phone on the same Wi-Fi.

The snippet reads an example route with `java.net.URL`, off the main thread. With OkHttp or Retrofit, use the same address. Retrofit needs a base URL that ends in `/`.

Two Android gotchas:

- **Cleartext.** Android blocks plain HTTP by default. With an `http://` address, allow cleartext traffic for that host in your network security config, as the snippet notes.
- **HTTPS.** An app trusts a CA you installed only if its network security config allows user certificates. Debug builds are enough. Copy CA to device on the Devices tab puts the CA in its Download folder for you to install.

Your manifest also needs the `INTERNET` permission. For device trust steps, see the Trust HTTPS on a device page.

To check it worked, run the app and open Traffic. The request shows at the top with its status. A `NetworkOnMainThreadException` or a cleartext error in Logcat means it never left the device.
