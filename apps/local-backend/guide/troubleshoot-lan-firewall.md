---
title: Phone can't reach the computer on Wi-Fi
summary: Check the network, the address, the firewall and client isolation when a phone gets no answer.
screen: [connect]
keywords: [phone, wifi, lan, firewall, network, timeout, isolation, vpn, address]
level: basics
questions: [Why can't my phone reach the backend on Wi-Fi?]
---
# When a phone on Wi-Fi gets no answer

A phone reaches the backend at your computer's network address, shown as Phone on Wi-Fi in Connect. The backend listens on all of the computer's networks, so the problem is usually on the way there.

Work through these in order:

1. **Same network.** The phone and the computer must be on the same Wi-Fi. A phone on mobile data or a guest network cannot see the computer.
2. **The right address.** Connect shows the first network address it finds. With a VPN, Ethernet and Wi-Fi together, that can belong to the wrong network. Compare it with the Wi-Fi address in your computer's network settings. If Connect says the computer is not on a network, join one and open Connect again.
3. **The firewall.** Your computer's firewall may block incoming connections to the backend's port. Allow the app or the port, then try again.
4. **Client isolation.** Some routers, especially guest, office and hotel networks, stop devices from talking to each other. Use another network or a phone hotspot.

To test, open the Phone on Wi-Fi address in the phone's browser. If that loads, or shows a certificate warning, the network is fine and the cause is in the app. For HTTPS, the certificate covers the network address it had when you created it. After the address changes, choose Create a new certificate in Settings.
