---
status: implemented
owner: implementer, reviewed by the integrator
created: 2026-12-27
plan: ../PLAN.md
---

# WS20: See every component, in every theme and language

## Problem

There are 125 story files with 356 examples, but a developer sees them only by starting Metro in another mode, one theme at a time and in two of the five languages. Nobody checks a component in eight themes that way.

## Decisions (owner, 2026-12-27)

1. A preview of all components inside the app, in all themes and languages.
2. The same in Storybook.
3. Storybook can be built as a website, so no separate site for components is needed.

## Decided defaults (implementer; the owner may change them)

| Question | Answer | Why |
| --- | --- | --- |
| Where do the examples come from? | The story files that exist. No second list | One place to write an example, and ESLint already asks for it |
| Who gets the screen in the app? | Development builds only, from the debug menu. No story text is in a release | 356 examples are weight and inside knowledge |
| Which views? | One theme, all themes (8), all languages (5), and a text size | What the owner asked for, plus the size that breaks layouts most |
| Does a view change the app? | Only while the page is open, and nothing is saved. The view of one theme shows it in the whole page, so a sheet or a toast has it too. Closing the page brings back what the person chose | An example then looks exactly as in the app |
| Does it need Storybook's own runtime in the app? | No. The stories use only `args` and `render`, so a small reader is enough | Storybook's runtime replaces the whole app |
| Which module does it belong to? | `storybook`. Removing that module removes the screen, the website and their packages | Without stories there is nothing to show |

## Behaviour

- **In the app:** Debug menu, then Components: a list by group with a search field. A component opens a page with its examples, and a bar with the view, the theme, the language and the text size. An example in the view "One" can be used. A tile in the views "Themes" and "Languages" opens that example in "One" with the theme and the language of the tile. The tile is one button: the example in it is only for looking.
- **In Storybook on the phone:** the bar gets all five languages and the same three views.
- **As a website:** one command opens Storybook in the browser, one builds it into a folder that any host can serve. The bar has the view, the theme and the language. What only a phone has, such as a map or a web page, shows a box with its name.

## Arabic beside English

The direction of a whole app is global in React Native. A tile in Arabic therefore gets its own: the layout through `direction`, and everything that asks for the direction (`useRtl`, and the text alignment of fields) through one override. The line height of Arabic text stays that of the app's own language. A sheet is drawn outside its tile, so it keeps the language and the direction of the app too. The page says so and names the way to see the real thing: change the language of the app.

## What the trial showed (T20.A1, 2026-12-28)

Tried with development builds on an iPhone simulator and an Android emulator, not on a real phone.

| Question | Answer |
| --- | --- |
| Does a tile keep its theme after it changes by itself? | Not with Unistyles 3.6.0. After about six seconds every animated view goes back to the theme of the app, because Reanimated draws a settled view again with the values that React knows, and a `ScopedTheme` is only on the native side. With 3.9.1 a button and a switch keep their theme on both phones, after waiting and after scrolling |
| Does a sheet have the theme of its example? | Yes in the view of one theme, because the whole page has it. A tile does not open sheets |
| Is an Arabic tile mirrored? | Yes: the layout, the arrows and the text of fields. Not a sheet, and not the line height |

All 125 components were then looked at in all themes on the iPhone. One was wrong: the background of `Screen` came from a view of another library, which a `ScopedTheme` does not reach. It now takes the colour from the theme itself.

So the view of all themes needs Unistyles 3.9.1. The owner approved that upgrade on 2026-12-28, and it went in as a pull request of its own (#276) before the page.

## What the check of the finished page found (2026-12-28)

Every component was opened in all themes on an iPhone simulator and an Android emulator, and nothing crashed. These faults were found and fixed after the merge:

| Fault | Fix |
| --- | --- |
| The example of `BottomSheet` opened inside its tile | The story no longer has a provider of its own |
| The keyboard covered the field of an example | The page keeps the field above the keyboard |
| A shake on the page opened a second debug menu | The two pages count as part of the menu |
| The icons and the year list logged an error, and the icons stopped the app for 7 to 16 seconds | The icons come 48 at a time. The year list says that it scrolls by itself |
| A dark tile with a whole page made the status bar white on a light page | The status bar follows the page |
| The back button of Android closed the page under an open sheet, in the whole app | Every sheet takes the button while it is open (`useSheetBackButton`) |
| Android needed 0.7 to 0.8 seconds to sort the countries, for every phone field | One sorter for the list, not one for every two names |

## Out of scope

- Changing `args` with controls inside the app. Storybook has them.
- Tests that compare pictures of components.
- Hosting the website.

## Acceptance criteria

- **AC-1** Every example of every story file can be found and opened in the app, without a list to maintain.
- **AC-2** An example shows in one theme, in all eight, and in all five languages, and a tile keeps its theme and language after it changes by itself.
- **AC-3** An Arabic tile in an English app is mirrored like the Arabic app: layout, icons that point somewhere, and the text in fields.
- **AC-4** Nothing the page does changes the theme, the language or the text size that the person chose for the app.
- **AC-5** A broken example shows its error in its own tile. The others go on.
- **AC-6** A release bundle has no story and no Storybook code, and `yarn verify:bundle` proves it.
- **AC-7** Storybook on the phone has the three views and all five languages.
- **AC-8** One command builds the website, and every example opens in a browser without an error.
- **AC-9** The website holds no value of an env file except the ones that components need.
- **AC-10** Removing the module `storybook` removes all of it, and adding it back brings it back.

## Order

1. This spec, with what the trial on both phones showed.
2. The reader and the screen in the app.
3. The views in Storybook on the phone.
4. The website, with its packages in a commit of their own.
