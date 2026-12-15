---
title: Trust HTTPS on a device
summary: Use Server and HTTPS in Settings when a device rejects the local HTTPS certificate.
screen: [connect]
keywords: [https, certificate, trust, android, ios, error]
level: basics
questions: [How do I use real HTTPS on a physical device?]
---
# When HTTPS fails on a device

A local certificate can be ready on your computer while a device still rejects it. Each device has its own trust store. In Settings, open Server and HTTPS. If it says HTTPS is off, choose Create certificate. Creating it does not change device trust.

Trusted on lists the simulators, emulators and devices the desktop app can see, each with its trust state. Choose Install CA beside a booted iOS simulator. Trust on this Mac affects the computer's browsers, not every device. Copy CA to device puts the public CA file in Download on an Android emulator or device; install it there through Settings, Security, Encryption and credentials, Install a certificate, CA certificate.

For a phone, use the QR code under Phone or tablet on Wi-Fi. It downloads the public certificate; the QR in Connect contains only the API address. On iPhone, install the downloaded profile in General → VPN & Device Management, then enable full trust in General → About → Certificate Trust Settings. On Android, install it as a CA certificate in the device's security settings. Android apps may also need a debug network security configuration that trusts user-installed CAs.

The browser dashboard does not change local trust stores; use the desktop app. Check the displayed result before retrying your app.

After changing networks, certificate status lists `missingAddresses`: current external IPv4 addresses absent from its SANs. Each status call rechecks the network and certificate. Make a new certificate if your address is missing.
