---
title: Android emulator can't reach the backend
summary: Use 10.0.2.2 from the Android emulator because localhost there is the emulator itself.
screen: [connect]
keywords: [android, emulator, 10.0.2.2, localhost, adb, cleartext, connection refused]
level: basics
questions: [Why can't the Android emulator reach localhost?]
---
# When the Android emulator can't connect

Inside the Android emulator, `localhost` and `127.0.0.1` mean the emulator itself, not your computer. A request to `localhost` finds nothing listening there and fails.

Use `10.0.2.2` instead. It is the emulator's alias for your computer. Open Connect and copy the Android emulator address, or pick Android emulator under Snippet. The port is the same one the backend uses on your computer.

The app does not set up `adb reverse` for you. If you set it up yourself, `localhost` in the emulator reaches your computer, but the address in Connect stays `10.0.2.2`.

Check these next:

- The backend is running. Connect shows its addresses only after it starts.
- For plain HTTP, Android blocks cleartext traffic by default. Allow it for `10.0.2.2` in your app's network security config.
- For HTTPS, the emulator must trust the local CA. The certificate already covers `10.0.2.2`. See the Trust HTTPS on a device page.
- The Devices tab in Connect lists the emulator when `adb` can see it, with its address and trust state.
