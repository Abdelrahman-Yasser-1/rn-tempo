# Design baselines

The PNG files here are what the design check compares each screen with (`scripts/design-shots.mjs --compare`, run by `.github/workflows/local-backend-design-check.yml` on every pull request that changes the app or the engine source). A shot fails the check when more than 0.1% of its pixels differ.

Each file is named `<visit>-<size>-<tone>.png`, for example `agents-1180-dark.png`.

## Make them in CI, not on your Mac

Baselines must come from the workflow: Linux Chromium with the `fonts-inter` and `fonts-jetbrains-mono` apt packages. A Mac draws the same screen with different fonts and anti-aliasing, so every shot would differ. Do not generate or commit baselines from a local run.

To make or refresh them:

1. In GitHub, open Actions, then "Local Backend design check", then "Run workflow". Pick the branch and turn on `update-baseline`.
2. When the run ends, download the `design-baseline` artifact. It holds only the PNG files.
3. Replace the PNG files in this folder with them and commit, in the same pull request as the design change.

With no PNG file here, the compare step is skipped with a notice, and the check passes.

## When a pull request fails the check

The `design-check` artifact of the run has `diff-<name>.png` for every shot that moved (the baseline faded, with the changed pixels in red) and `compare.json` with the share of pixels that moved in each shot. If the change is intended, refresh the baselines as above.

Times, request durations and the last-hour chart in the Traffic and Agents screens are painted grey in the PNG files, because they change on every run.
