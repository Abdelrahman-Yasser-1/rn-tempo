# Harbor tokens

Use `var(--md-bg)`, `var(--md-ink)` and the other `--md-*` properties in new
components. All custom properties must use the `--md-` prefix. Import
`lightTokens` or `darkTokens` from `tokens.ts` when JS needs values; keys omit the
prefix. The tests parse the CSS and compare every value to both typed palettes.

The Harbor palette comes from the approved Signal design in
`specs/ws17-backend-app-v2/designs/4-signal.html`: calm blue accents, cool page
and panel surfaces, and macOS system fonts (SF Pro and SF Mono). Status colours
always accompany a word and a shape.

Light is the default; the OS dark preference applies unless the root has
`data-tone="light"`. Set `data-tone="dark"` to force dark. Remove `data-tone` to
follow the OS. Shared sizing and typography values are identical in both themes.

Surfaces are `bg`, `panel`, `inset`, `line` (quiet separator) and `border` (component
boundary). Use `raised` for buttons and fields, `sel` and `on-sel` for filled
selection, `sidebar` for the translucent sidebar, and `track` for segmented
controls. Use `on-accent` on accent fills. GET, POST, PUT, PATCH and other methods
use `sub`; DELETE uses `red`. `separator`, `focus-ring` and `focus-offset` include the design's border and
outline values. Apply focus tokens in a component's `:focus-visible` rule.

Spacing tokens end in their pixel value; radii cover 0/2/3/4/5/6 px and round
(50%). Type roles are large title (26 px), title (17), headline (14), body (13),
small (12), label (11), and code (12, mono). Use each role's size, line-height and weight together. Additional
weight, tracking and mono line-height tokens preserve the design's variants.
Mark new animated elements with `data-md-motion` to disable their animations,
transitions and smooth scrolling when reduced motion is requested.

The stylesheet only declares namespaced tokens and opt-in reduced motion. The
old `--bg` and related tokens stay untouched until the old UI goes away in phase D.
