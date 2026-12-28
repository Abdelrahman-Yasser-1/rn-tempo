# @rn-tempo/create-app

Makes a React Native app from the RN-TEMPO template: sign-in, navigation, theming, five languages with right-to-left, tests, and the modules that you choose. After that, `tempo` manages the project: it writes screens and components, and adds or removes environments and modules.

```sh
npx @rn-tempo/create-app@beta MyApp          # asks you
npx @rn-tempo/create-app@beta MyApp --yes    # the defaults, no questions
cd MyApp
yarn tempo --help
```

You need Node 24 and what [React Native needs](https://reactnative.dev/docs/set-up-your-environment). It is a beta: things can still change before 1.0.0. Everything is in the [docs](https://rn-tempo-docs.vercel.app/docs/getting-started/create-project).

Every command accepts `--yes` (defaults, no prompts), `--json` (one JSON result on stdout, logs on stderr; see the [CLI docs](https://rn-tempo-docs.vercel.app/docs/cli)) and `--cwd <dir>`.

## Modules

```sh
yarn tempo feature list
yarn tempo feature remove samples
yarn tempo feature add samples [--dry-run] [--force] [--template <path|gh:...>] [--json]
```

`feature add` fetches the template of the `templateVersion` in `.tempo.json`, renames it like your
project and restores the module: its files, the `@tempo-feature` regions in shared files, dependencies
(pinned like the template), env keys and package.json scripts. It never overwrites existing files
(use `--force`) and never guesses: a region whose position is ambiguous is listed as a conflict and
printed for a manual merge. `--dry-run` lists the changes without writing. `--json` prints
`{ ok, feature, features, dryRun, added, updated, conflicts, followUps }`. Run `yarn install` (and pods) afterwards.

`tempo g ... --dry-run` also previews the barrel, locale, i18n and route updates; `--json` lists them
in `updated`, and `--register` adds a kebab-case deep link to `src/navigation/linking.ts`.

This package is written in TypeScript (`src/`) and built with tsdown into `dist/`.
