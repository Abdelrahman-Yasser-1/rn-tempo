---
description: Run yarn verify:changed before finishing; never claim done with failing checks.
globs: '**'
---

# Verification

Run `yarn verify:changed` before you finish any task, and `yarn verify` before every push. Never claim done with failing checks.

| Command                                                | What it runs                                                                                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `yarn verify:changed`                                  | eslint and prettier on changed files, ls-lint, `tsc --noEmit`, jest on related tests; the full `yarn verify` when a config file changed (`--pr` prints a Markdown report) |
| `yarn verify`                                          | typecheck, eslint (`--max-warnings=0`), dependency ownership, env files, feature READMEs, node tests, prettier check, ls-lint, i18n check, knip, `jest --ci`              |
| `yarn verify:bundle`                                   | production bundle dry run for iOS and Android (slow; after dependency upgrades)                                                                                           |
| `yarn storybook:web:build && yarn storybook:web:check` | with the module `storybook`: every story opens in Chrome without an error (slow; after changing a story, a stand-in in `.storybook/` or a UI package)                     |
| `yarn lint:fix`, `yarn format`                         | auto-fix lint and formatting                                                                                                                                              |
| `yarn spec:check`                                      | every AC of `implemented`/`verified` specs has a linked test                                                                                                              |
| `yarn test:node`                                       | every `node --test` suite of the `scripts/` helpers (also `test:ai-log`, `test:ai-sync`)                                                                                  |

- Fix the cause; do not silence it. No `any`, no `@ts-ignore`, no `eslint-disable` without a `-- reason`, no `console`.
- No literal `TODO` / `FIXME` comments (`sonarjs/todo-tag` fails). Write hand-off notes as `WS<N> (task x.y): ...` or open an issue.
- Component props are `Readonly<Props>` (`sonarjs/prefer-read-only-props`). Use `type`, not `interface`.
- When you call eslint with an explicit file list, add `--no-warn-ignored` (ignored paths such as `scripts/ai-log` otherwise warn and fail `--max-warnings=0`).
- Paste the trimmed command output into the PR description. Show UI changes on iOS and Android, light and dark, `en` and `ar`.
- If a check fails for a reason outside your change, say so; do not hide it.

```
# ✅
yarn verify:changed && git commit -m "feat(items): add item details screen"

# ❌
git commit --no-verify -m "wip"
```
