---
title: Settings
summary: Change a backend's port, HTTPS, CORS and other settings from one page.
screen: [settings]
keywords: [port, https, certificate, cors, save, backend, simulate, offline, slow network]
level: advanced
---
# Backend settings

Settings is one page per backend. The list on the left shows its sections: Server and HTTPS, Responses, Simulate, Sign-in and OAuth, Push and webhooks, Automated tests, Team on a team server, and Backup.

Server and HTTPS holds the port, HTTPS, CORS and the certificate. Changes wait in a save bar at the bottom, which names what changed. Save writes them together; when the port or HTTPS changed it says Save and restart. Command or Control and S saves, and Discard or Escape puts the saved values back after you confirm. Simulate and the token lifetimes in Sign-in use the same bar. The other sections still have their own save buttons.

Simulate makes the backend slow, failing or offline on purpose with a network preset, a delay, server errors, dropped connections and a rate limit. While anything is simulated, an amber bar under the title bar of every place says what, with Turn off and Open Simulate.

When there is no certificate, the page says HTTPS is off and offers Create certificate. Trusted on lists the devices this computer can see, with their trust state and an install button for each.

Check an origin tells you whether a browser page on that origin may call the backend with the settings on screen. If the port is taken, Start on this port starts the backend once on another one, so you can save it.

Viewers and editors on a team server see every section read-only.
