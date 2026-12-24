# TempoApp

A React Native app created from [RN-TEMPO](https://github.com/Abdelrahman-Yasser-1/rn-tempo). What the product does, its environments and its integrations are in [`PROJECT.md`](PROJECT.md).

## Run it

You need Node 24, Corepack, and the native toolchains: Android Studio with JDK 17 or newer, and Xcode with Ruby and Bundler on macOS.

```sh
corepack enable
yarn install          # packages and git hooks
yarn pods             # iOS only
yarn backend          # the local backend; keep it running
yarn ios:dev          # in a second terminal, or: yarn android:dev
```

Sign in with `emilys` / `emilyspass`, or create an account. The backend is the folder [`backend/`](backend/README.md): endpoints and test data that you can change. If the project has a `server/` folder, the app talks to that one, and its README says how to start it.

There are three environments: `dev`, `staging` and `prod`. Replace `dev` in the commands above to run another one. `.env.staging` and `.env.prod` hold secrets and are not in git: copy `.env.example`, and set the address of your real API and your keys.

## Find your way around

The app is organised by feature. Everything a feature needs is in its folder; `shared/` holds only what several features use.

```
src/
  features/    one folder per feature: its screens, components, hooks, API calls, store and utils
  shared/      components, hooks and utils that any feature can use
  services/    the device, the network and third-party SDKs
  navigation/  navigators, routes and deep links
  app/         start-up steps and providers
  theme/       colors, spacing, typography
  locales/     translations, one file per feature and language
```

Start with `src/features/home`: it is small and shows the usual shape. Each feature has a `README.md` with its purpose, routes and exports.

**Where does new code go?** If one feature uses it, put it in that feature. Move it to `shared/` when a second feature needs it. The full rule is in [`ai/rules/architecture.md`](ai/rules/architecture.md).

## Common tasks

| I want to                         | Do this                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| Add a feature                     | `yarn tempo g feature <name>`                                                             |
| Add a screen to a feature         | `yarn tempo g screen <Name> --feature <name>`                                             |
| Add a component                   | `yarn tempo g component <Name> --feature <name>`, or without `--feature` for a shared one |
| Add an API call                   | `yarn tempo g endpoint <feature>.<name>`                                                  |
| Add or change a text              | Edit `src/locales/<language>/<name>.json`, in every language                              |
| Add an icon                       | `yarn icons:search <word>`, then `yarn icons:add <name>`                                  |
| Turn an optional module on or off | `yarn tempo feature list`, then `yarn tempo feature add <name>` or `remove <name>`        |

## Before you push

```sh
yarn verify:changed   # checks only what you changed
yarn verify           # everything: types, lint, formatting, translations, tests
```

Git hooks run the fast checks on every commit. Commit messages follow `type(scope): subject`, for example `feat(auth): add password reset`.

## Read more

- [`AGENTS.md`](AGENTS.md): every command and the rules of the codebase, for people and AI tools
- [`ai/rules/`](ai/rules): one short file per topic, such as styling, forms, testing and security
- [`specs/`](specs/README.md): what each feature must do
