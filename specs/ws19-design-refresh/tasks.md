# WS19 tasks

Format: `- [ ] T<id> (AC…) <summary>`. Each phase is one branch and one pull request from an up-to-date `main` (amendment 52). Docs, specs and `ai/rules` ship with the task (amendment 53). Tick a box in the commit that completes the task.

## Phase A: the theme (`ws19/a-theme`)
- [x] T19.A0 (AC-13) Find what costs the frames: the same flow on the same day, with and without the text change of WS18, and with fewer parts in the list. Found: the extra room for letters costs nothing (iPhone simulator, two runs each, UI and JS threads. Opening a screen: 58/53 and 58/52 with it, 57/53 and 56/53 without. Sending a form: 58/57 and 57/58 with it, 57/58 and 57/57 without). The opening of the list is T19.D3.
- [x] T19.A1 (AC-1) `shapes` in the theme, by platform, with a test for both. ADR-037.
- [x] T19.A2 (AC-2) Page and content colours, in the four palettes. Every contrast test runs for both platforms.
- [x] T19.A3 (AC-12) Room for Arabic in every text style. The large titles of phase D use `display`, which is big enough already.

## Phase B: controls (`ws19/b-controls`)
- [x] T19.B1 (AC-3, AC-4) Buttons and icon buttons: shape, size, press.
- [x] T19.B2 (AC-3) Fields, selects, pickers, one-time code, checkbox.
- [x] T19.B3 (AC-3) Chips, filter bar, segmented control, switch.

## Phase C: content (`ws19/c-content`)
- [x] T19.C1 (AC-5) `ListGroup`, and rows with an icon on a coloured shape. Settings and Profile use it. Help keeps its accordion, which has the same shape.
- [x] T19.C2 Cards, messages, accordion, sheets, dialogs.

## Phase D: titles (`ws19/d-titles`)
- [x] T19.D1 (AC-6) The large title that goes under the bar.
- [x] T19.D2 (AC-7) Home, the list of items, an item, notifications.
- [ ] T19.D3 (AC-13) The list of items opens without missing frames. Better than before, but the goal of 57 frames in every second is not met. The numbers are in the docs page about the frame rate.

## Phase E: around the screens (`ws19/e-around`)
- [x] T19.E1 (AC-8) The tab bar of Android.
- [x] T19.E2 (AC-9) Toasts above the tab bar.
- [x] T19.E3 (AC-10) The logo of the start screen and of the lock.
- [x] T19.E4 (AC-11) Forms and the keyboard.

## Phase F: animations (`ws19/f-animations`)
- [x] T19.F1 (AC-17, AC-18) `lottie-react-native` and `LottieAnimation`, with the colours of the theme. ADR-038.
- [x] T19.F2 (AC-16) The bars of the logo as a second indicator of `Loader`.
- [x] T19.F3 (AC-17) Animations on the empty and the failed screens.
- [x] T19.F4 (AC-19) The start, looked at frame by frame on both phones.

## Phase G: proof (`ws19/g-proof`)
- [x] T19.G1 (AC-14, AC-15) The tour of every screen, the flows, the modules. On an iPhone simulator with iOS 26 and an Android emulator with Android 16, not on a real phone. All 18 flows pass on Android and 15 on the iPhone: the other three are for Android only. CI removes each module and adds it back.
- [x] T19.G2 (AC-13) Frame rates, in the docs, with every moment below the goal.
- [x] T19.G3 The docs of the design system, with pictures. The spec stays open for T19.D3 alone.
