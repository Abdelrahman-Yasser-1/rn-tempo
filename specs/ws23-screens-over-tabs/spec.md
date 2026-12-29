# WS23: Screens over the tabs

- **Status:** in progress · 2026-12-29
- **Owner's wish (2026-12-29 17:18):** only the pages of the tabs show the tab bar. A screen that opens from them has none, unless it needs it.
- **Owned paths:** `template/src/navigation/**`, `template/src/services/toast/tabBarRoom.ts`, the navigation types in `template/src/features/**`, `packages/cli/src/lib/register.ts` and its tests, `template/e2e/**`, the navigation pages of the docs, ADR-044.

## Decisions

| Question | Answer | Why |
| --- | --- | --- |
| How does the bar go away? | The screens open in a stack above the tabs | A bar that is hidden by a flag jumps, and the space below the page changes in the middle of the movement |
| Which screens keep the bar? | Home, Profile and Settings | Every other screen is a step into something, with a Back button |
| What is below a screen that a link opened? | The tab it belongs to | Back from `settings/theme` goes to Settings, not to Home |
| Do the lists of routes keep their names? | Yes: `HomeStackParamList`, `ProfileStackParamList`, `SettingsStackParamList` | Features and the CLI use them |

## Acceptance criteria

- **AC-1** Home, Profile and Settings show the tab bar. Every other screen covers it, on Android and iPhone.
- **AC-2** Back, the gesture and the button of the system return to the tab a person came from, in the state they left it.
- **AC-3** A link that starts the app has the right tab below it. A link into the running app opens above what is on the screen.
- **AC-4** After signing out no opened screen stays.
- **AC-5** A page, a floating button and a message end above the bar where there is one, and at the edge of the screen where there is none.
- **AC-6** `yarn tempo g screen … --register --stack Home` adds a screen without the bar, also in a project that was made before this change.
- **AC-7** A project can keep the bar on a screen. The docs say how.
