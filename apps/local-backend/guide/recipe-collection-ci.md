---
title: Run my collection in CI
summary: Run a folder of saved requests in the app, then run the same thing from the command line in CI.
screen: [requests]
keywords: [ci, runner, run, cli, junit, collection, saved requests, tests, recipe]
level: testing
questions: [How do I run my collection in CI?, How do I run saved requests from the command line?]
---
# Run my collection in CI

1. In Requests, save your requests into one folder. Add checks under Tests where it matters. A request with no checks passes when its status is below 400.
2. Choose Run beside the folder in the sidebar, or open the folder and choose its Run button. The report lists each request with its status, checks and time. Re-run failed sends only the ones that failed.
3. Choose Copy CLI command. It gives something like `mockyard run ./shop Shop --junit report.xml`, with `--env` when you ran in an environment other than Local.
4. Commit the backend folder. Saved requests live under `requests/` and environments under `environments/`. Secret values stay in `.data` and are not committed, so pass them in CI with `--var name=value`.
5. In CI, start the backend first, for example `mockyard serve ./shop --test-mode`, which turns delays off. The `mockyard` command comes from the `@rn-tempo/local-backend` package, so install it or run it with `npx`.
6. Then run the copied command. It exits with 1 when a request fails or nothing ran, so the job fails too. `--junit` writes a report your CI can show, and `--json` prints the full result.

Local uses the address `serve` answers on. Add `--base-url` to point it somewhere else. Export JSON and Export JUnit in the report save the same files from the app.
