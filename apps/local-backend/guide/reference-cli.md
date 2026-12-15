---
title: Command line
summary: Serve, create, import, export and back up backends from a terminal with the mockyard command.
screen: [home]
keywords: [cli, command line, terminal, npx, serve, web, create, import, export, snapshot, trust, mcp]
level: advanced
questions: [How do I run a backend from the terminal?]
---
# Command line

The engine package installs the `mockyard` command. Run it with `npx @rn-tempo/local-backend` and the same arguments. Each command takes a backend folder, written `<dir>` here. `--help` prints the full usage.

With no command it runs `web`: the dashboard in a browser on `127.0.0.1` only, with a one-time login code. `--backends-dir` picks where backends live, `--admin-port` its port, and `--no-open` skips opening the browser.

- `serve <dir>` runs one backend. `--port` overrides the port, `--http` turns HTTPS off, `--no-watch` stops reloading on file changes and `--test-mode` starts in test mode. `--seed <text>` makes random values repeat. `--no-mcp` turns off its MCP endpoint.
- `create <dir>` makes a backend, with `--name`, `--port` and `--preset` (`empty`, `crud-starter`, `products`, `tempo-template` or `shop-demo`).
- `certs <dir>` creates an HTTPS certificate with mkcert. It never changes a trust store.
- `trust mac`, `trust ios [--device <udid>]` and `trust android [--serial <id>]` add the local CA to a trust store.
- `import <dir> --from <file|url>` creates or updates a backend from a spec or collection. `--preview` shows the result without writing.
- `export <dir> --to openapi|postman` prints the file, or writes it with `--out`.
- `snapshot export <dir> <file.zip>` and `snapshot import <file.zip> <dir>` back up and restore.
- `types <dir>` prints TypeScript types, or writes them with `--out`.
- `mcp [<dir>]` connects an AI agent over stdio. See the Connect an AI agent page.
- `server` runs the team server.

For `run`, `expect` and `check`, see the Command line for tests page.
