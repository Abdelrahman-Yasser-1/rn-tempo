# WS20 tasks

Format: `- [ ] T<id> (AC…) <summary>`. Each phase is one branch and one pull request from an up-to-date `main` (amendment 52). Docs, specs and `ai/rules` ship with the task (amendment 53). Tick a box only when its test or picture exists.

## Phase A: the spec and the trial (`ws20/a-spec`)
- [x] T20.A1 The trial on both phones: does a tile keep its theme after it changes by itself, does a sheet opened from a tile have the theme of the tile, and is an Arabic tile mirrored. The answers are in the spec.
- [x] T20.A2 (AC-3) `useRtl` follows a part of the screen with its own direction. The text of fields and the text aligned to the end follow it too.

## Phase B: the screen in the app (`ws20/b-app`)
- [x] T20.B1 (AC-1) The reader of story files, the list by group and the search.
- [x] T20.B2 (AC-1, AC-6) Metro finds the story files in a development build without Storybook. A release has none of them, and `yarn verify:bundle` checks it.
- [x] T20.B3 (AC-2, AC-4, AC-5) The page of a component: one theme, all themes, all languages, the text size. A broken example shows its error in its tile.
- [x] T20.B4 (AC-10) The module `storybook` owns all of it. Docs page with pictures.

## Phase C: Storybook on the phone (`ws20/c-storybook`)
- [x] T20.C1 (AC-7) The three views and all five languages in the bar.

## Phase D: the website (`ws20/d-web`)
- [ ] T20.D1 (AC-8) The packages, in a commit of their own, and one command each to run and to build.
- [ ] T20.D2 (AC-8) What only a phone has shows a box with its name. Every example opens in a browser without an error, and a script checks it.
- [ ] T20.D3 (AC-9, AC-10) No value of an env file that is not needed. The module owns the packages and the scripts. Docs page. Close the spec.
