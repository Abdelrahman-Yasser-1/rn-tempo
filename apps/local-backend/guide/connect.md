---
title: Connect
summary: Choose the API address for your computer, simulator, emulator or phone.
screen: [connect]
keywords: [address, android, ios, emulator, certificate, qr, snippet, cors, framework]
level: basics
---
# Point your app at the backend

Choose Connect in the toolbar or on a Home card. Start the backend to see its addresses, then the snippet, then the QR codes, which sit beside them in a wide window. Copy the address appropriate for the device running your app, and use it as the API base address in your app's configuration.

This Mac and iOS simulator use `localhost`. The Android emulator uses `10.0.2.2`, which reaches the host computer from the emulator. Phone on Wi-Fi uses this computer's network address. Your phone must be on the same Wi-Fi network and able to reach that address and port.

Under Snippet, pick your framework and where the app runs to copy ready setup code. For a web framework it also shows whether CORS allows your dev server, with a button to allow it.

A phone address comes with a QR code; over HTTPS a second QR downloads the CA for the phone. Connect is the one place for QR codes. On a team server, Connect shows the Public API address instead.

If HTTPS fails on a device, open Settings, Server and HTTPS. Its separate phone QR code downloads the public certificate. Creating a certificate on the computer does not automatically make a simulator, emulator or phone trust it.
