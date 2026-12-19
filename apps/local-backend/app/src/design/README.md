# Night Yard tokens

Use `var(--md-ink)`, `var(--md-chalk)` and the other `--md-*` properties in
components. All custom properties use the `--md-` prefix, so they never clash with
the old UI's `--bg`, `--panel` and related names. Import `darkTokens` or
`lightTokens` from `tokens.ts` when JS needs values; keys omit the prefix. The
tests parse the CSS and compare every value to both typed palettes.

The values come from `specs/ws17-backend-app-v2/designs/5-night-yard-tokens.json`
(amendment 64), with the design's own names. Note that `ink` is the page surface
and `chalk` is the main text; this is the reverse of the old Harbor naming.

Dark is the default. `data-tone="light"` on the root switches to the light
mapping; there is no OS media query in the stylesheet. `useAppearance` sets
`data-tone` from the saved choice (Dark when nothing is saved), and System sets it
from the OS.

- **Surfaces:** `ink` (page), `panel`, `elev`, `elev2` (hover and selected rows),
  `input`; lines `line`, `line2`, `line3`.
- **Text:** `chalk`, `dim` (secondary), `faint` (counts and hints; raised from
  the design file so it meets 4.5:1 on `elev2`, UX-21), `ghost` (placeholders
  only; it does not meet AA for text).
- **Signals, one meaning each:** `live` (you, local, live, the primary action),
  `machine` (agents and machine-written data), `healthy` (2xx, passing), `failed`
  (errors, 4xx/5xx, blocked), `mock` (mock origin, fixtures). Each has a `-dim`
  tint for chip and row backgrounds. Status colours always come with a word and a
  shape. Warnings use `live`, as the design's warning toast does.
- **Type:** `ui`, `mono`, `ar` font stacks; sizes `fs-xs` 11 to `fs-title` 17;
  line heights `lh-tight`, `lh-ui`, `lh-ar`; weights `fw-regular`, `fw-medium`,
  `fw-semibold`.
- **Space, radius, motion, sizes:** `s1`–`s10` (2 to 28 px), `r1`–`r6` and `full`,
  `d1`–`d3` and `ease`, plus the design's fixed sizes (`row`, `control`,
  `titleBar` and so on) and `shadow-popover`, `shadow-modal`.
- **Focus:** apply `box-shadow: var(--md-focus)` with `outline: none` in a
  component's `:focus-visible` rule.

Three values differ from the design file so both themes pass WCAG AA. The owner
chose these on 2026-12-11:

- `control-border` is the faint grey, for control outlines that need 3:1 (the
  design's `line` tokens are 1.2 to 1.8:1 and stay for quiet separators).
- Light `live` is `#A05D00` instead of `#A86200`, which was 4.45:1 on the page.
- `on-live`, the text on amber fills, is the design's `#221703` in dark and white
  in light, where `#221703` is 3.7:1.

The light `-dim` tints are not in the design file; they are each light signal
colour at 10%, which keeps the signal text above 4.5:1 on its own tint.

The design ships Inter, JetBrains Mono and Noto Sans Arabic. They are not bundled
yet, so the stacks fall back to the system faces (`-apple-system`, `Segoe UI`,
`Cantarell` or `Ubuntu`).

Mark new animated elements with `data-md-motion` to disable their animations,
transitions and smooth scrolling when reduced motion is requested.

Buttons use the base styles in `ui/base.css`: a plain `<button>` is the secondary style, and the class `primary`, `ghost` or `danger` picks a variant (`sm` makes it small).
