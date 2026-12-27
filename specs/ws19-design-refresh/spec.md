---
status: approved
owner: implementer, reviewed by the integrator
created: 2026-12-27
plan: ../PLAN.md
---

# WS19: A design that is native to each phone

## Problem

The app works, but it looks like 2020. Buttons and fields are nearly square with dark outlines, pages are white on white, titles are small and centred. An iPhone and an Android phone show the same screens, so the app belongs to neither.

Two moments are also slower than the rest: the list of items opens at 52 frames per second on an iPhone simulator, and sending a form at 57.

## Decisions (owner, 2026-12-25)

1. Native to each phone: Liquid Glass on the iPhone, Material 3 Expressive on Android.
2. Softer corners, bigger titles, livelier colours.
3. The green and the IBM Plex font stay.
4. Animations for the start, for empty and failed screens, and a loader of our own beside the one of the system (2026-12-27).

## Decided defaults (implementer; the owner may change them)

| Question | Answer | Why |
| --- | --- | --- |
| One set of components or two? | One. What differs is in the theme, by platform | A screen is written once, and a test can check both |
| How do corners differ? | By role, not by size: `control`, `field`, `chip`, `check`, `group`, `row`, `card`, `sheet`, `dialog`, `media`, `tile` | `radii.sm` is shared by buttons and checkboxes today, so one number cannot make only the buttons round |
| Page and content | A light grey page, white content on it. In the dark, black page and lighter content | Both systems do this. It replaces outlines, and only the light half of two tokens changes |
| Titles | The first screen of each tab has a large title at the start edge, which goes under the bar while scrolling, where the small one shows. Other screens have the small one: centred on the iPhone, at the start on Android | What each system does |
| Lists in Settings, Help, Profile | iPhone: one white group with lines that begin at the text. Android: single rows, 2 apart, round outside and nearly square between | The shapes of iOS 26 Settings and of Material 1.14 |
| Icons in these rows | On a small coloured shape: a rounded square on the iPhone, a circle on Android | It brings colour, and rows are found faster |
| Pressing | iPhone: the control gets a little smaller. Android: a ripple of our own, because the system's one is not cut at round corners in React Native 0.88 | AC-M-1 of WS18 stays: only `transform` and `opacity` move |
| Tab bar on Android | The one we have, 64 high, with a pill of 56 x 32 behind the chosen icon | Material's own sizes |
| Toast | Above the tab bar, on both | At the top it covers the buttons of the header for four seconds, and "Undo" is far from the thumb |
| New libraries | None, except `lottie-react-native` for the animations | The owner asked for them on 2026-12-27. ADR-038 |

## Values

| Role | iPhone | Android | Used by |
| --- | --- | --- | --- |
| `control` | full | full | Button, IconButton, segmented control |
| `field` | 14 | 12 | TextField, Select, pickers, one-time code |
| `chip` | full | 8 | Chip, FilterBar |
| `check` | 6 | 4 | Checkbox |
| `group`, `row` | 26, 0 | 16, 4 | Grouped lists: outside, and between rows |
| `card` | 26 | 16 | Card, messages, accordion |
| `media` | 12 | 12 | Small pictures in rows |
| `tile` | 8 | full | The coloured shape behind the icon of a row, 30 points wide and 40 |
| `sheet` | 34 | 28 | BottomSheet |
| `dialog` | 34 | 28 | Dialog, Modal |

Android's numbers come from Material Components 1.14 (`m3_sys_shape_corner_value_*`, `ListItem.First`, `ListItem.Middle`, `m3_chip_corner_size`, `m3_alert_dialog_corner_size`, `m3_comp_nav_bar_*`). The iPhone's are measured on iOS 26.

## Acceptance criteria

- **AC-1** Every corner comes from a role of the theme. A test holds the values of both platforms, whichever one Jest runs as.
- **AC-2** Text on every surface passes WCAG AA, and outlines of fields 3:1, in the four palettes, light and dark, on both platforms.
- **AC-3** Buttons, fields and chips have the shapes of their platform, and a target of at least 44 x 44 on the iPhone and 48 x 48 on Android.
- **AC-4** Pressing shows at once: a ripple inside the shape on Android, a smaller control on the iPhone. With Reduce Motion nothing gets smaller, and the press still shows.
- **AC-5** Settings and Profile use one shared grouped list. The questions of Help open in place, in a group of the same shape. Its text starts at the same edge as the title above it.
- **AC-6** Home, Profile and Settings have a large title. It goes under the bar while scrolling, and the small title shows there. Both fade on the UI thread, with `opacity` only. A screen reader finds one title, not two.
- **AC-7** The list of items has one side margin for its title, search, chips and rows.
- **AC-8** On Android the chosen tab has a pill behind its icon, right to left too. On the iPhone the bar stays the system's.
- **AC-9** A toast never covers a button of the header, the tab bar or an open keyboard.
- **AC-10** The start screen and the cover of the app lock show the green logo of the app icon.
- **AC-11** Dragging a form down closes the keyboard on the iPhone. The button of a form can be reached without closing it first.
- **AC-12** Arabic text has room above and below its line in every text style.
- **AC-13** In a release build both threads draw at least 57 frames in every measured second on the simulator and the emulator, also while the list of items opens and while a form is sent. The docs have the numbers.
- **AC-14** Every screen was looked at on both platforms, light and dark, in English and Arabic, and with extra large text.
- **AC-15** Every module can still be removed and added back.

- **AC-16** `Loader` has two indicators: the spinner of the system, which stays the default, and the moving bars of the logo.
- **AC-17** Empty and failed screens play an animation once and stay on its last picture. One file has the colours of every palette, light and dark. Screen readers skip it. A crash and the small sheets keep their icon.
- **AC-18** With reduced motion nothing of this moves.
- **AC-19** When the app starts, the logo takes one beat and is gone within a second. The change from the native start screen cannot be seen, nothing waits for the animation, and the app opens also when it cannot play.

## Contracts

- **C6** gets `shapes`, a group of roles, next to `radii`. `background` becomes the page and `surface` the content on it, in the light theme too. `link` is the brand colour as text, because the green of the buttons is too light for text on a grey page. ADR-037.
- The public props of the shared components stay. New: `Screen` `largeTitle`, `ListGroup`, a `tone` for the icon of a `ListItem`.

## Out of scope

- Colours taken from the wallpaper (Material You), widgets, tablets with two columns.
- Other fonts.
- The portal and the docs site.
