---
title: Connect an AI agent
summary: Let Claude Code, Codex or Cursor read a running backend over MCP.
screen: [connect]
keywords: [mcp, ai, agent, claude, codex, cursor, token, stdio]
level: advanced
---
# Connect an AI agent over MCP

An AI coding agent can talk to your backend through the Model Context Protocol (MCP). It sees the same live backend as the app, so it can check what endpoints exist while it writes the code that calls them.

The easiest way in is the `mcp` command. Add it to your agent as a stdio server, for example `claude mcp add mockyard -- npx @rn-tempo/local-backend mcp`. It finds the backend that's running and connects to it. If several are running, add `--backend` and the backend's name. If none is running, pass the backend's folder and the command serves it itself.

Agents that speak HTTP can use the address shown in the engine's start-up line, which ends in `/mcp`. They need the token saved in `~/.tempo-local-backend/mcp/token` as a bearer token. The address only answers on this computer, and the port stays the same between runs.

For now the agent can read the backend's status and its endpoints. More tools, with permissions you choose, are on the way.
