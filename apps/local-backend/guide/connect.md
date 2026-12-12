---
title: Connect
summary: Choose the API address for your computer, simulator, emulator or phone.
screen: [connect]
keywords: [address, android, ios, emulator, certificate, qr, snippet, cors, framework]
level: basics
---
# Point your app at the backend

Choose Connect in the toolbar after opening a backend. Start it to see its addresses. Copy the address appropriate for the device running your app, and use it as the API base address in your app's configuration.

This Mac and iOS simulator use `localhost`. The Android emulator uses `10.0.2.2`, which reaches the host computer from the emulator. Phone on Wi-Fi uses this computer's network address. Your phone must be on the same Wi-Fi network and able to reach that address and port.

Under Snippet, pick your framework and where the app runs to copy ready setup code. For a web framework it also shows whether CORS allows your dev server, with a button to allow it.

A phone address comes with a QR code, also under Device QR in the toolbar and on Home. Scanning it opens the address; it does not install a certificate. On a team server, Connect shows the Public API address instead.

If HTTPS fails on a device, open Settings and find Certificates. Its separate phone QR code downloads the public certificate. Creating a certificate on the computer does not automatically make a simulator, emulator or phone trust it.
