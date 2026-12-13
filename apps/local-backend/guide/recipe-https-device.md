---
title: Use real HTTPS on a physical device
summary: Serve the backend over HTTPS and make a phone on your Wi-Fi trust it.
screen: [settings]
keywords: [https, certificate, phone, device, trust, mkcert, ios, android, recipe]
level: advanced
questions: [How do I serve HTTPS to my phone?, How do I call the backend over HTTPS from a real device?]
---
# Use real HTTPS on a physical device

Creating a certificate needs mkcert on this computer. On macOS, install it with `brew install mkcert`.

1. Join the phone and this computer to the same Wi-Fi, then start the backend.
2. Open the backend's Settings. Under Certificates, choose Create certificate. It covers this computer's Wi-Fi address as well as `localhost`.
3. Under Server, tick Use HTTPS and choose Save settings. Then choose Restart now.
4. Under Certificates, scan the code under Phone with the phone's camera. It downloads the public certificate.
5. Install it and turn on full trust in the phone's settings. The Trust HTTPS on a device page has the steps for iPhone and Android, including the Android network security configuration your app may need.
6. Open Connect in the toolbar and copy the Phone on Wi-Fi address. It now starts with `https://`. Use it as your app's API address.
7. Send a request from the app and check that it shows in Traffic.

If your computer gets a new Wi-Fi address, choose Create a new certificate so it covers the new address, then restart. The Devices and HTTPS trust page shows which devices trust the certificate.
