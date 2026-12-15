---
title: Connect an AI agent
summary: Let Claude Code, Codex or Cursor read a running backend over MCP.
screen: [connect]
keywords: [mcp, ai, agent, agents page, undo, activity, claude, codex, cursor, token, stdio, profile, permissions, snapshot, openapi, handler, records, users, runner, network]
level: advanced
questions: [How do I let Claude or Cursor edit my mocks?]
---
# Connect an AI agent over MCP

An AI coding agent can talk to your backend through the Model Context Protocol (MCP). It sees the same live backend as the app, so it can check what endpoints exist while it writes the code that calls them.

The easiest way in is the `mcp` command. Add it to your agent as a stdio server, for example `claude mcp add mockyard -- npx @rn-tempo/local-backend mcp`. It finds the backend that's running and connects to it. If several are running, add `--backend` and the backend's name. If none is running, pass the backend's folder and the command serves it itself.

The Agents page in the app copies a ready setup for Claude Code, Codex or Cursor that uses the HTTP address, token included, plus a note for your AGENTS.md. The address answers on this computer only and keeps its port.

The page also turns agent access on or off and picks the profile. A machine with no saved profile starts in Read only; a saved profile is kept. Standard lets the agent read and make changes, read only keeps it to reading, and full lets it delete and call other hosts. Before each batch of changes a snapshot is saved, and the page lists every tool call with Undo. Request logs reach the agent marked as data, with sign-in headers hidden.

With those tools an agent can change endpoints and records, import an OpenAPI file, add test users, send requests, slow the network and check which requests your app sent. Writing handler code needs the full profile.
