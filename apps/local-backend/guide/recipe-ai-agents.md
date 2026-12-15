---
title: Let an AI agent edit my mocks safely
summary: Give Claude Code, Codex or Cursor access to a backend and undo any batch of its changes.
screen: [connect]
keywords: [ai, agent, mcp, claude, codex, cursor, snapshot, undo, recipe]
level: advanced
questions: [How do I let an AI agent edit my mocks safely?, How do I undo what an agent changed?]
---
# Let an AI agent edit my mocks safely

1. Start the backend and open Agents in the rail. If several backends are running, pick one under Backend.
2. Under Agent access, tick Let coding agents connect over MCP. Read only is the default on a new installation. Keep Read only while the agent only needs to look, or Standard to let it make changes. Full also lets it delete, write handler code and call other hosts.
3. Under Connect an agent, pick Claude Code, Codex or Cursor and choose its Copy button. Paste the setup where the line under the tabs says. The copy holds a token, so keep it out of files you commit. AGENTS.md copies a note for your project.
4. Ask the agent for the change, such as a new endpoint or an error scenario.
5. Watch Agent activity. Every tool call shows there as it happens.
6. With Standard or Full, a snapshot is saved before each batch of changes. If a batch is wrong, choose its Undo button and confirm. The backend goes back to how it was before that batch, including anything you changed since.

Before undoing, the backend saves its current state as another snapshot. The app has no Snapshots list yet, but the agent can list and restore snapshots with its tools. A scenario the agent switches on is not part of a snapshot. For the `mcp` command and the profiles in detail, see the Connect an AI agent page.
