---
title: Connect an AI agent
summary: Let Claude Code, Codex or Cursor read a running backend over MCP.
screen: [connect]
keywords: [mcp, ai, agent, agents page, undo, activity, claude, codex, cursor, token, stdio, profile, permissions, snapshot, openapi, handler, records, users, runner, network]
level: advanced
questions: [How do I let Claude or Cursor edit my mocks?]
---
# Connect an AI agent over MCP

An AI coding agent can talk to your backend through the Model Context Protocol (MCP). It sees the same live backend as the app, so it can check the endpoints while it writes code that calls them.

The easiest way in is the `mcp` command. Add it to your agent as a stdio server, for example `claude mcp add mockyard -- npx @rn-tempo/local-backend mcp`. It finds the backend that's running and connects to it. If several are running, add `--backend` and the backend's name. If none is running, pass the backend's folder and the command serves it itself.

The Agents page copies a ready setup for Claude Code, Codex or Cursor over stdio or HTTP, plus a note for your AGENTS.md. Add agent gives each agent its own named token, shown once; Revoke stops that agent only, and Connected lists who is live or idle.

With MCP off, the page shows Turn on MCP. Then it picks the profile. Standard lets the agent read and make changes, read only keeps it to reading, and full lets it delete and call other hosts. A snapshot is saved before each batch, and every tool call is listed with Undo. Request logs reach the agent marked as data, with sign-in headers hidden.

With those tools an agent can change endpoints and records, import an OpenAPI file, add test users, send requests and slow the network. Writing handler code needs the full profile.
