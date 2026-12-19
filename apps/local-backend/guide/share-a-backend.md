---
title: Share a backend
summary: Give someone outside your network a link to the API of a running backend.
screen: [connect]
keywords: [share, link, tunnel, public, cloudflare, key, expiry, read-only, qa]
level: advanced
questions: [How do I share my backend with QA?]
---
# Share a backend with a link

A share link lets a tester, a designer or a phone on mobile data reach a running backend, like port forwarding in a code editor. It opens a Cloudflare quick tunnel, so `cloudflared` has to be installed (`brew install cloudflared` on a Mac). You don't need a Cloudflare account.

Choose **Share a link…** from a backend's menu, the Backend menu or Connect, or open **Share** on the rail. An open link shows on the backend's Home card, with **Stop sharing**.

A private link is the default. Its address carries a key the first time someone opens it, and their browser keeps it after that. An app or a script can send the key in the `x-tempo-share-key` header. Team members appears once you choose Share through a team server; those links skip `cloudflared`, and only people with an account there can open them, with their own team token. A public link needs no key, so anyone with the address can use it.

Pick how long it lives: 1, 8 or 24 hours, or until you stop it. Read-only mode lets through only requests that read. The link has its own limit of requests a minute.

The link reaches your endpoints and the API docs, never the admin API or the AI agent connection. Requests through it show as shared in Traffic. Revoke the link or stop the backend and it stops at once. Event streams don't go through quick tunnels.
