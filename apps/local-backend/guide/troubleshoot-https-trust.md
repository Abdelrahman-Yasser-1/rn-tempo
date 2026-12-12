---
title: Trust HTTPS on a device
summary: Use Certificates in Settings when a device rejects the local HTTPS certificate.
screen: [connect]
keywords: [https, certificate, trust, android, ios, error]
level: basics
questions: [How do I use real HTTPS on a physical device?]
---
# When HTTPS fails on a device

A local certificate can be ready on your computer while a device still rejects it. Each device has its own trust store. In Settings, find Certificates and choose Create certificate if none exists. Creating it does not change device trust.

In the desktop app, boot an iOS simulator, then choose Trust on this simulator beside its name. Trust on this Mac affects the computer, not every device. Send to Android emulator copies the public CA file to Download; on the emulator, install it through Settings, Security, Encryption and credentials, Install a certificate, CA certificate.

For a phone, use the certificate QR code under Settings → Certificates. It downloads the public certificate; the QR in Connect contains only the API address. On iPhone, install the downloaded profile in General → VPN & Device Management, then enable full trust in General → About → Certificate Trust Settings. On Android, install it as a CA certificate in the device's security settings. Android apps may also need a debug network security configuration that trusts user-installed CAs.

The browser dashboard does not change local trust stores. Use the desktop app or the terminal commands shown in Certificates. Check the displayed result before retrying your app.
