---
title: Connect an AI agent
summary: Let Claude Code, Codex or Cursor read a running backend over MCP.
screen: [connect]
keywords: [mcp, ai, agent, claude, codex, cursor, token, stdio, profile, permissions, snapshot, openapi, handler, records, users, runner, network]
level: advanced
---
# Connect an AI agent over MCP

An AI coding agent can talk to your backend through the Model Context Protocol (MCP). It sees the same live backend as the app, so it can check what endpoints exist while it writes the code that calls them.

The easiest way in is the `mcp` command. Add it to your agent as a stdio server, for example `claude mcp add mockyard -- npx @rn-tempo/local-backend mcp`. It finds the backend that's running and connects to it. If several are running, add `--backend` and the backend's name. If none is running, pass the backend's folder and the command serves it itself.

Agents that speak HTTP can use the address shown in the engine's start-up line, which ends in `/mcp`. They need the token saved in `~/.tempo-local-backend/mcp/token` as a bearer token. The address only answers on this computer, and the port stays the same between runs.

The standard profile lets the agent read and make changes. Before each batch of changes it saves a snapshot, so you can restore it to undo them. Pass `--profile read-only` to keep an agent to reading, or `--profile full` to let it delete and call other hosts. Request logs reach the agent marked as data, with sign-in headers hidden.

With those tools an agent can change endpoints and records, import an OpenAPI file, add test users, send requests, slow the network and check which requests your app sent. Writing handler code needs the full profile.
