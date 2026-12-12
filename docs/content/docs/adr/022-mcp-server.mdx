---
title: "ADR-022: MCP server"
description: "AI agents drive a running backend over MCP: one tool set, a stdio command and a loopback HTTP listener"
---

- **Status:** accepted · 2026-12-12
- **Task:** T17.G1

## Context

Agents such as Claude Code, Codex and Cursor should be able to read and change a backend the way the app does: list
endpoints, switch scenarios, read the request log. The spec asks for one tool set over two transports, stdio and
Streamable HTTP, with Origin and Host checks and a localhost bind. The checks below were taken from the MCP
specification of 2026-07-28 and the TypeScript SDK 1.32.2 on 2026-12-12:

- Servers must check `Origin` and answer `403` to one they don't trust, should bind to `127.0.0.1` when local and
  should authenticate.
- Protocol-level sessions and `Mcp-Session-Id` are gone, so a server can treat each `POST` on its own.
- The SDK's own Host and Origin options are deprecated in favour of the server doing its own checks.

## Decision

**MCP has its own listener.** `serve` opens a plain-HTTP server on `127.0.0.1`, apart from the public port (which
binds `0.0.0.0` and is often HTTPS) and the admin port (a new random port and token each launch). The MCP port is
kept in `.data/mcp-port`, so an agent's configuration keeps working across restarts. `--mcp-port` picks one and
`--no-mcp` turns it off. The engine started as a library has MCP off unless asked.

**Every request is checked before the SDK sees it:** loopback socket addresses, a loopback `Host`, no `Origin` or a
loopback one, `POST /mcp` only, and the per-install token as `Authorization: Bearer`. The token lives in
`~/.tempo-local-backend/mcp/token` (0600), made on first use, so it can be pasted into an agent once.

**Stateless.** Each `POST` gets a fresh server and transport with JSON answers and no session ids, which matches the
2026-07-28 specification and keeps no state between requests.

**Tools call the admin API.** Each tool sends the same `/__admin` request the app does, over loopback with the admin
token. Validation, roles and change history stay in one place, and a tool can't do what the admin API can't.

**stdio attaches.** Each running backend writes a record to `~/.tempo-local-backend/mcp/running/`. The `mcp` command
picks one (by `--backend`, by folder, or the only one) and relays stdio to its HTTP endpoint, so the agent and the app
see the same live backend. Given a folder that no engine serves, it starts that backend itself on free loopback ports.

**The SDK is the one new dependency** (`@modelcontextprotocol/sdk`, owner's yes on 2026-12-12), in the engine only.
Version 1 was chosen over the split version 2 packages because one package holds both the server and the client the
contract tests need.

## Consequences

- Share links already close `/mcp`, and the public port answers `404` there.
- Team mode serves MCP at `/b/<id>/__mcp` behind the backend's API keys (an `admin` key gets the standard profile, a `read-definition` key read-only); its tools call the team server's admin route with the same key. The hosted web mode is not covered yet.
- Permissions, the full tool set and the app's AI & MCP page follow in T17.G2 to G4.

## Alternatives

Serving `/mcp` on the public port would put it on the LAN and behind mkcert certificates that some agents reject.
Serving it on the admin port would tie the agent's configuration to a port and token that change every launch.
Giving tools direct access to the engine's internals would skip the admin API's checks and history.
