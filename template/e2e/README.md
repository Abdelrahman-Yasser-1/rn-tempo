# End-to-end tests

[Maestro](https://docs.maestro.dev) flows that drive the real app, in release mode, against the local backend. They need no internet.

```
config.yaml   workspace settings
flows/        one file per test
subflows/     steps that several flows share: a clean start, signing in, opening a link
scripts/      JavaScript that a flow runs, for what YAML cannot do
```

## Run on Android

Install Maestro once: `curl -fsSL "https://get.maestro.mobile.dev" | bash`. Start an emulator, then:

```sh
yarn e2e:build                                     # builds the app; needed again after a code change
yarn backend                                       # in a second terminal, keep it running
adb reverse tcp:8555 tcp:8555                      # lets the emulator reach it as localhost
adb install -r android/app/build/outputs/apk/dev/release/app-dev-release.apk
yarn e2e
```

One flow only: `maestro test e2e/flows/auth-login.yaml`. With more than one device connected, add `--device <id>` (`adb devices` lists them).

## Run on the iOS simulator

The simulator shares your computer's network, so there is no port to forward.

1. `API_BASE_URL` in `.env.dev` must be `http://localhost:8555`, as in a new project. If you changed it, put it back afterwards.
2. Run `yarn backend` in a second terminal.
3. Run `yarn ios:dev:release`, which builds, installs and starts the app.
4. Run `maestro test e2e --exclude-tags android`.

## Measure how smooth the app is

`frame-rate.yaml` moves through the app with the frame rate switched on, and writes the frames per second of both threads for each action to Maestro's log. Nothing else should be busy on your computer.

```sh
maestro test --test-output-dir e2e/.output e2e/flows/frame-rate.yaml
grep -rh JsConsole e2e/.output | sed 's/.*JsConsole: //'
```

It passes with any number, because a slow machine drops frames that a phone draws. Add `-e MIN_FPS=55` to make it fail when one second had fewer frames than that.

## Write a flow

- Start with the `launch-clean` subflow, so a flow never depends on another one.
- Find elements by `id`, which is the `testID` in the code (`<screen>.<element>`). Use text only to check what the user reads.
- Name the file `<feature>-<what>.yaml` and list the acceptance criteria it covers under `tags:`. `yarn spec:check` counts them.
- Android and iOS differ in small ways: use `open-link` to open a link (iOS asks first) and `assert-chosen` to check a radio button. Put a step for one platform under `when: platform:`.
- After an action that loads something, use `extendedWaitUntil`. Never use a fixed wait.
- Leave shared data as other flows expect it. The seeded user is `emilys`, and flows check the first name Emily.

## When a flow fails

Maestro saves screenshots, the commands and logs under `e2e/.output/`. The backend stores what flows write in `backend/.data/`; delete that folder to go back to the seed data.

In CI the flows run nightly and on pull requests labelled `e2e`, see `.github/workflows/e2e.yml`.
