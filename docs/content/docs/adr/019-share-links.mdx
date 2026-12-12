---
title: "ADR-019: Share links"
description: "Share a running backend with a public link through a pluggable tunnel provider, Cloudflare quick tunnels by default"
---

- **Status:** accepted · 2026-12-12
- **Task:** T17.I1 (the default was decided by amendment 64)

## Context

People want to show a backend to someone who is not on their network: a tester, a designer, a client, a phone on
mobile data. VS Code solves the same problem with port forwarding. The engine must never expose its admin API or its
MCP endpoint, so a share has to open the public API only, with a key by default, and stop on time.

The three providers named by the spec were compared from their own documentation on 2026-12-12:

| | Own team server relay | Cloudflare quick tunnel | ngrok |
| --- | --- | --- | --- |
| Account | The team server's own accounts | None | An ngrok account and token |
| Cost | The owner's server | Free | Free plan, paid plans above it |
| Limits | The owner's server | 200 requests in flight, then `429`; no Server-Sent Events | 1 GB out and 20,000 requests a month, 4,000 a minute |
| What strangers see | The API | The API | A warning page before HTML in a browser, until they click through |
| Terms | The owner's | For testing and development, no uptime guarantee | ngrok's terms |
| Latency | One hop to the owner's server | Cloudflare's nearest edge | ngrok's nearest edge |
| Address | The team server's | A new `trycloudflare.com` address each time | A dev domain per account |
| Binary | None, the engine already speaks to it | `cloudflared`, a separate program | `ngrok`, a separate program |

## Decision

**Cloudflare quick tunnels are the default** (amendment 64): no account, no cost, HTTPS on a public address. The
owner's team server relay is the team-mode option. ngrok stays out until someone asks for it, because it needs an
account and its warning page gets in front of strangers.

**Providers are pluggable.** A provider implements `ShareProvider`: `status()` says whether it can run here,
`start(origin)` opens a tunnel to a local address and returns its public URL, and the tunnel it returns has `stop()`
and a `closed` promise for when it ends by itself. The default can change without touching the rest.

**The engine never downloads or bundles `cloudflared`.** Fetching or shipping a program for the user's computer is
an install, which the owner decides on separately. The engine looks for `cloudflared` on the `PATH` and reports "not
installed" when it is missing.

**A share has its own listener.** The engine opens a second server on `127.0.0.1` with a free port and points the
tunnel at it, so nothing changes on the backend's own port and every request on the share listener is known to come
through the link. In front of the public API it checks, in this order:

1. The share is still on and not past its expiry (1 h, 8 h, 24 h or until stopped). An expired share stops itself.
2. The path is part of the public API. `/__admin`, `/mcp` and every other `/__` path stay closed, except `/__health`
   and the API docs.
3. Visibility. **Private**, the default, needs the share key in the `x-tempo-share-key` header, or once as `?key=`,
   after which an HTTP-only cookie keeps it. **Team** needs a team sign-in, which only the team relay can check: the
   relay vouches for each request it passes, as described below. **Public** is an explicit choice that comes back
   with a warning.
4. Read-only mode, when it is on, lets through `GET`, `HEAD` and CORS preflights only.
5. The share's own rate limit, per minute, for the whole link.

Requests that pass are answered by the same public handler as the backend's port. They are marked `shared` in the
request log, and the link's own address counts as an allowed CORS origin. One backend has one share at a time.
Revoking it, stopping the backend or quitting the app stops the share and its tunnel.

## The team relay

A team link goes through the owner's own team server instead of Cloudflare, so only people with an account there can
open it. The owner chose that **any enabled team account** may open a team link, whatever its backend roles.

- **Team tokens.** Every account can make its own team tokens under its profile (`GET`, `POST` and
  `DELETE /__hub/me/tokens`). A token (`tlt_...`) is shown once; the server keeps only its hash. It works only for
  the relay and for team links, never for the hub or the admin API. A disabled account's tokens stop working.
- **The relay.** To share, the engine connects out to `<server>/__relay` by WebSocket with the sharer's token, over
  HTTPS (plain HTTP only on loopback). The server answers with the link, `<public origin>/r/<id>/`. The token stays
  in memory for the share's life and never appears in the share status.
- **Visitors** send their own token in `x-tempo-team-token`. When the server has no separate public host, a browser
  signed in to the dashboard works too, and a change must come from the dashboard's own origin. The server strips
  the token and the session cookie, sets the visitor's address itself and passes the request over the relay.
- **The proof.** The engine adds a random header made for this tunnel to each request it passes to the share
  listener, and the gate checks it in constant time and removes it. A request from anywhere else, with or without a
  guessed proof, gets 401.
- **Limits.** Bodies are buffered up to 8 MB each way, a request waits at most 30 seconds (then 504), a dropped relay
  answers 502, an account opens at most three relays at a time, and team links carry no WebSocket upgrades.
  Answers are sandboxed like any public answer on the team server.

## Consequences

- The admin API gains `GET`, `POST` and `DELETE /share`, for the owner only. The app's share dialog (T17.I3) builds on
  them.
- Quick tunnels change address every time and carry no Server-Sent Events, so a shared backend's event streams do
  not work through the link. The guide page says so.
- Tests run a stand-in `cloudflared` script, so CI needs no network and no Cloudflare account.

## Alternatives

Serving the share on the backend's own port with a flag would make every LAN request look like a possible shared
one and would rely on headers that a client on the LAN can forge. Making the team relay the default would ask every
user to run a server first. Bundling `cloudflared` with the app would add a binary to sign, update and ship on three
platforms, and the owner has not chosen to do that.
