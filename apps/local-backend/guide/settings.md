---
title: Settings
summary: Change a backend's port, HTTPS, CORS and other settings from one page.
screen: [settings]
keywords: [port, https, certificate, cors, save, backend, simulate, offline, slow network, oauth, token]
level: advanced
---
# Backend settings

Settings is one page per backend, with its sections in a list on the left. Team shows on a team server, to admins only; its changes save at once.

Server and HTTPS holds the port, HTTPS, CORS and the certificate. Changes wait in a save bar that names them. Save writes them together, or Save and restart when the port or HTTPS changed. Command or Control and S saves, and Discard or Escape puts the saved values back after you confirm. Responses, Simulate and Sign-in and OAuth use the same bar.

Simulate makes the backend slow, failing or offline on purpose. While anything is simulated, an amber bar under the title bar of every place says what, with Turn off and Open Simulate.

Sign-in and OAuth holds the OAuth mock, its clients and addresses, and the token lifetimes. Push and webhooks holds push keys, webhook targets and the capture inbox; keys and targets hold secrets, so each saves at once with its own button.

With no certificate, HTTPS reads off, and Create certificate makes one and turns HTTPS on. Trusted on lists the devices this computer sees, with an install button for each.

Check an origin tells you whether a page on that origin may call the backend. If the port is taken, Start on this port starts the backend once on another one, so you can save it.

Viewers and editors on a team server see every section read-only. Hide all tips, at the foot of each section, turns off the tips every screen shows on its first visit.

See Local backend security.
