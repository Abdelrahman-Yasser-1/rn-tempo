---
title: Quick start for Swift
summary: Call your backend from an iOS app with URLSession and allow plain HTTP if you need it.
screen: [connect]
keywords: [swift, ios, urlsession, ats, info.plist, simulator, iphone, snippet, quick start]
level: basics
questions: [How do I call my backend from Swift?, How do I allow plain HTTP on iOS?]
---
# Connect a Swift app

Start the backend and choose Connect in the toolbar. On the Your app tab, find Snippet and set Framework to Swift. Runs on starts at iOS Simulator, which uses `localhost`. For an iPhone, pick Phone on Wi-Fi to get this computer's network address; the phone must be on the same Wi-Fi.

Copy the Swift block. It loads an example route of your backend with `URLSession.shared.data(from:)`. Its `appending(path:)` call needs iOS 16 or later.

**Plain HTTP.** App Transport Security blocks `http://` by default. When the backend does not use HTTPS, the snippet notes that you need an exception in `Info.plist`: add `NSAllowsLocalNetworking` under `NSAppTransportSecurity`. On a phone, iOS may also ask for Local Network permission the first time; allow it.

**HTTPS.** The simulator must trust the local CA. Use Install CA on the Devices tab, then restart your app. For an iPhone, see the Trust HTTPS on a device page. To switch the backend to HTTPS, select Use HTTPS in Settings and restart the backend.

To check it worked, run the app and open Traffic. The request shows at the top with its status. If you see an ATS or certificate error in Xcode's console instead, nothing reached the backend.
