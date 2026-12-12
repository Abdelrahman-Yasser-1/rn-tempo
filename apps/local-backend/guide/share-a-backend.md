---
title: Share a backend
summary: Give someone outside your network a link to the API of a running backend.
screen: [connect]
keywords: [share, link, tunnel, public, cloudflare, key, expiry, read-only, qa]
level: advanced
---
# Share a backend with a link

A share link lets a tester, a designer or a phone on mobile data reach a running backend, the way port forwarding works in a code editor. It opens a Cloudflare quick tunnel, so `cloudflared` has to be installed on your computer. You don't need a Cloudflare account.

A private link is the default. Its address carries a key the first time someone opens it, and their browser keeps it after that. An app or a script can send the key in the `x-tempo-share-key` header. A public link needs no key, so anyone who finds the address can use the API.

Choose how long the link lives: 1 hour, 8 hours, 24 hours or until you stop it. Read-only mode lets through only requests that read. The link also has its own limit of requests a minute.

The link reaches your endpoints and the API docs, never the admin API or the AI agent connection. Requests through it show as shared in Traffic. Revoke the link, or stop the backend, and it stops working at once. Event streams don't go through quick tunnels.
