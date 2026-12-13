---
title: Command line for tests
summary: Run saved requests, check logged requests and compare with an OpenAPI file in CI with exit codes.
screen: [home]
keywords: [cli, ci, test, run, junit, expect, expectations, check, openapi, exit code, test mode]
level: testing
questions: [What exit codes does mockyard run return?]
---
# Command line for tests

These `mockyard` commands exit with 1 when something fails, so a CI job fails with them. Start the backend first with `serve <dir> --test-mode` for fast, repeatable answers.

**Run a collection.** `run <dir> <collection>` sends a collection's saved requests in order. Name a folder as `"Shop/Orders"`. A request fails when it gets no answer or a status of 400 or more.

- `--env <name>` picks the environment. It defaults to Local.
- `--var name=value` sets a variable, and can repeat.
- `--base-url <url>` sets the address to call.
- `--junit <file>` writes a JUnit report, and `--json` prints the report as JSON.

**Check logged requests.** `expect <dir> --file <expectations.json>` reads the requests the backend logged in `.data/logs` and checks them against the expected ones. The file is a list, or an object with an `expectations` list. `--since <iso>` checks only requests after a time, for example `2026-12-12T09:00:00Z`. `--json` prints the results as JSON.

**Compare with a contract.** `check <dir> --openapi <file>` compares the backend with an OpenAPI file and lists what is missing or different. `--json` prints the report as JSON.

In test mode a request can keep its delays with the header `x-tempo-test-delays: 1`, and its faults with `x-tempo-test-faults: 1`.
