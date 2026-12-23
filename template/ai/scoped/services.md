# src/services

Infrastructure code with no UI of its own: HTTP, storage, secure storage, security, flags, remote config, logger, i18n, linking, toast, network, files, crash reporting, firebase. Each service is a kebab-case folder.

## Layout

```
services/<kebab-name>/
  <camelName>.ts (+ test)       usually named after the service: toast/toast.ts
  <PascalName>.tsx (+ test)     only when the service ships a provider or component
  <kebab-sub>/                  one nested level at most (services/security/pinning/)
```

Two nested levels is a lint error.

## Rules

- Import the file you need through the alias: `@services/toast/toast`. Services have no barrel, except optional modules (`app-icon`, `cms`), which export through `index.ts` because features depend on them as a whole.
- All HTTP goes through `request()` from `@services/http` with a Zod schema. Storage goes through `@services/storage`; tokens only through `@services/secure-storage`.
- Read env through `ENV` from `@config/env`, never `process.env` or `react-native-config` directly.
- Log through `@services/logger`: no `console`, no secrets, tokens or PII in log lines.
- Services do not import features or screens. Features and shared code import services, not the reverse.
- Every service has tests. Mock only native modules; network tests run against the local backend, and one route is overridden with MSW's `server.use(...)`.
- A new runtime dependency needs an ownership entry in `eslint.config.mjs` (`yarn lint:deps`).

## Generators

There is no generator for a service folder. Copy the shape of an existing one (for example `src/services/toast`), and add the tests in the same commit.

Full rules: `ai/rules/architecture.md`, `ai/rules/api.md`, `ai/rules/state.md`, `ai/rules/security.md`.
