---
status: approved
owner: implementer, reviewed by the integrator
created: 2026-12-29
plan: ../PLAN.md
---

# WS21: A soft and simple look

## Problem

The owner wants the app simpler and smoother, from the start screen to the last setting. Today green is on every button, rows carry coloured squares, fields have dark outlines, and lists are dense. The colour of the brand is used so much that nothing stands out.

## Decisions (owner, 2026-12-29)

1. The look of the approved preview: a grey page, white content, black buttons, very round corners, large titles at the start edge, a lot of space.
2. The colour of the brand is a small accent. The four palettes stay and differ only in that accent.
3. Android gets a floating tab bar in the shape of a pill. The iPhone keeps the system's glass bar.

## Decided defaults (implementer; the owner may change them)

| Question | Answer | Why |
| --- | --- | --- |
| What is `primary` now? | Ink: black in the light, white in the dark. The brand colour moves to `accent` | Every button, switch and chosen thing follows without a change of its own |
| Corners by platform? | One set for both. The roles stay | The owner's examples look the same on both phones |
| Coloured squares behind the icons of rows | Gone, with `tone` | The preview has plain icons |
| Outline of a field | A hairline that is only decoration. The field is seen by its white fill and its label, and has a ring of 2 points in ink while in use | A dark outline is what made forms look heavy |
| Checkboxes, radio buttons, switches | Keep an outline of 3:1 | They have no fill of their own that would show them |
| Splash | The logo alone, on the page of the first screen, light or dark as the phone is | No jump of colour when the app appears |
| Pictures of the samples | The real ones of the catalog, on a soft colour for each category | The drawn ones of the preview were examples |
| New libraries | None | |

## Values

| Token | Light | Dark |
| --- | --- | --- |
| `background`, the page | `#F4F4F5` | `#0E0E10` |
| `surface` | `#FFFFFF` | `#1A1A1D` |
| `surfaceVariant` | `#E9E9EC` | `#2B2B30` |
| `primary`, `textPrimary`, `focus` | `#151517` | `#FFFFFF` |
| `textSecondary` | `#5F5F67` | `#A9A9B2` |
| `hero`, with `onHero` in white | `#151517` | `#26262B` |

| Palette | `accent` light | `accent` dark | `spark` |
| --- | --- | --- | --- |
| default | `#1B8354` | `#54C08A` | `#F5BD02` |
| ocean | `#0369A1` | `#38BDF8` | `#2DD4BF` |
| forest | `#15803D` | `#4ADE80` | `#FACC15` |
| sunset | `#C2410C` | `#FB923C` | `#FB7185` |

| Role | Corner | Used by |
| --- | --- | --- |
| `control`, `chip` | full | Buttons, chips, the tab bar |
| `field` | 20 | Fields, pickers, the boxes of a code |
| `check` | 8 | Checkbox |
| `group`, `card` | 28 | Grouped lists, cards, messages |
| `row` | 0 | Rows inside a group |
| `media` | 20 | Pictures in rows and cards |
| `tile` | 24 | The square behind a logo or a large icon |
| `hero` | 32 | The large card of Home |
| `sheet` | 38 | Sheets, 8 from the edges of the screen |
| `dialog` | 32 | Dialogs |

Buttons and fields are 56 high, round icon buttons 48, chips 44. Content is 20 from the edge, on the screens for signing in 24.

## Acceptance criteria

- **AC-1** Every palette has the same page, content and ink. Only `accent`, `spark` and `link` differ. A test checks it.
- **AC-2** Text passes 4.5:1 on what it lies on, in all eight themes, also on a pressed button. Outlines of checkboxes, radio buttons and switches, and the ring of a field in use, pass 3:1.
- **AC-3** Every control shows that it is pressed, chosen, on or off, in the light and in the dark.
- **AC-4** Both phones have the same corners.
- **AC-5** The tab bar of Android floats above the content. The chosen tab is a black capsule with icon and name, the others an icon with a name for screen readers. Nothing can be hidden behind the bar for good: lists end above it, and buttons, toasts and the keyboard keep clear of it.
- **AC-6** Pressing the chosen tab goes back to the start of its stack, as before.
- **AC-7** The native start screen, the first frame of React and the first screen have the same colour, in the light and in the dark, also when the app is set to another mode than the phone.
- **AC-8** With reduced motion nothing slides or grows.
- **AC-9** Home is complete without the modules `samples` and `cms`.
- **AC-10** Every screen was looked at on both phones, light and dark, in English and Arabic, and with extra large text.
- **AC-11** Every module can still be removed and added back.
- **AC-12** Every flow of `e2e/flows` passes on both phones.

## What it replaces

- WS19 decision 1 and its table of values: the corners of each platform, the coloured shape behind icons, the tab bar of Android.
- WS19 AC-2, only for the outline of fields. WS19 AC-1, AC-5 and AC-8 in what they say about platforms.

## Contracts

- **C6** gets `accent`, `spark`, `hero` and `onHero`, and the role `hero` in `shapes`. `primary` is ink. `palette.gray` has no blue in it, and the tinted greys of the brands are gone. ADR-041.
- `ListItem` loses `tone`.

## Out of scope

- Other fonts, tablets with two columns, the portal and the docs site.
- The template's name and logo.
