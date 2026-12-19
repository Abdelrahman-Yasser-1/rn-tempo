---
title: Local backend security
summary: Control handler trust, network binding and public API keys.
screen: [settings, endpoints]
keywords: [trust, handler, network, access key, basePath, security]
level: advanced
---
# Local backend security

`serve --require-trust` makes handler endpoints return 503 **Folder not trusted** until you trust the folder in Mockyard. Other endpoints work. Trust is remembered by real path in `~/.tempo-local-backend/trusted-folders.json`, outside the backend. In the desktop app a banner offers Trust folder, and Settings, Folder trust offers Stop trusting; handler routes read Blocked until trusted. Revoking trust takes effect immediately. MCP refuses handler writes while untrusted. CLI `create` trusts new folders; plain CLI `serve` keeps running handlers without the gate.

`listenOnNetwork: false` in `backend.json` binds `127.0.0.1`; true binds `0.0.0.0`. Missing means true for compatibility. Settings, Server and HTTPS has this as Listen on your network; saving restarts the backend. Mobile app and Shop demo presets use the network; other presets use loopback.

Local backends support `publicAccess: "key"`. Admins read `GET /__admin/access-key` or rotate with `POST /__admin/access-key/rotate`; both return `{ "key": "…" }`. In Settings, choosing Key shows the key with Copy and Rotate, and Connect's snippet sends `x-tempo-access-key`. The random key lives in `.data/access-key` with owner-only permissions. Rotation invalidates the old key immediately. App-user bearer auth applies separately.

`GET` and `PUT /__admin/settings/network` expose `listenOnNetwork` and `publicAccess`. Omitted access fields stay unchanged when older clients save network settings.

A 404 for a path that matches after adding `basePath` includes a `hint`, for example `Did you mean /api/v1/products?`, repeated in `detail`.
