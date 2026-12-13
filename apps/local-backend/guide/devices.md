---
title: Devices and HTTPS trust
summary: See each simulator, emulator, phone on your Wi-Fi and browser, its address and whether it trusts the local CA.
screen: [connect]
keywords: [devices, simulator, emulator, android, ios, wifi, network, certificate, trust, ca]
level: basics
questions: [How do I see which devices trust HTTPS?]
---
# Devices

Open Connect and choose the Devices tab. It lists the booted iOS simulators, the Android emulators and USB devices that adb sees, and the browsers on this Mac. Each row shows the address that device uses for this backend: `localhost` for simulators and browsers, `10.0.2.2` for the Android emulator, and this computer's network address for a USB device.

Phones, tablets and other computers that called the running backend over Wi-Fi in the last hour show too, under On your network. Each one is named from what its app or browser says about itself, such as iPhone or Pixel 8, with its network address, how many requests it sent and when it last called. They use this computer's network address.

Each row also shows whether the device trusts the local CA: Trusted, Installed but not trusted, Not installed, or Unknown. Unknown means the device does not let the app read it, so check it yourself. A device on your network is always Unknown.

Nothing changes until you press a button. Install CA adds the CA to a simulator; restart your app afterwards. Copy CA to device puts it in an Android device's Download folder, and Open security settings takes you to where you install it. Only builds whose network security config trusts user CAs, usually debug builds, accept it. Trust on this Mac asks first and needs your password.

For a phone on Wi-Fi, scan the QR code to download the CA, then follow the steps under it. Home shows the same list with each state.
