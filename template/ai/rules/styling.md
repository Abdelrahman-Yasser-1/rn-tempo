---
description: Unistyles 3 styling with theme tokens, no literals, RTL-safe and scaled sizes.
globs: src/**/*.tsx,src/**/styles.ts
---

# Styling

Style with `StyleSheet.create` from `react-native-unistyles` and theme tokens. Never use raw colors or sizes.

- Styles live in a `styles.ts` next to the component (`Button/styles.ts`).
- `StyleSheet` from `react-native` is **forbidden everywhere**, including `src/shared/components/**`.
- Lint: `react-native/no-color-literals`, `react-native/no-inline-styles` and `react-native/no-unused-styles` are errors.
- Use semantic tokens (`theme.colors.*`) first. Reach for `theme.palette` (Saudi primitives such as `palette.sa[600]`) only for component variants that no semantic token covers. No raw hex, ever.
- Use `borderStrong` for boundaries that identify enabled inputs and selectable controls. Use `border` for decorative dividers and card edges.
- `background` is the page and `surface` is what lies on it (cards, rows, fields, sheets). `primary` is ink (black or the dark tone of a palette in the light, white in the dark) for buttons and chosen things, with `onPrimary` on it. The brand colour is `accent` for small things and `link` for text. A dark card is `hero` with `onHero`.
- Gradients: only the three of `@theme/gradients` (a hero, the ground of a picture, a fade behind something that floats). Buttons, pages, cards and text stay plain.
- Corners come from `theme.shapes` by role (`control field chip check group row card media tile hero sheet dialog`), the same on both platforms. Use `theme.radii` only when no role fits.
- Themes: 4 palettes (`default`, `sapphire`, `amber`, `orchid`) x light/dark. Only use semantic tokens so every variant works; read `theme.name` (`light`/`dark`) and `theme.paletteName` when you must branch. Mode and palette are chosen with `useAppTheme()` (`setMode`, `setPalette`).
- Typography uses IBM Plex Sans Arabic via the `typography` variants (family per weight); never set `fontFamily` by hand.
- Tokens come from `src/theme/tokens.ts`: `colors` (e.g. `primary`, `onPrimary`, `surface`, `textPrimary`, `border`, `error`), `spacing` (`none xxs xs sm md lg gutter xl xxl xxxl` = 0, 2, 4, 8, 12, 16, 20, 24, 32, 48; `gutter` is the side margin of a screen), `radii` (`none sm md lg xl full`), `typography` variants (`display h1 h2 h3 title body bodyMedium bodyStrong bodySmall label caption button`), `shadows` (`boxShadow` strings), `zIndex`.
- Scaling helpers in `@theme/scaling` (base design 390x844): `px`, `pxH` (clamped at 1.2), `fontPx` (clamped at 1.15), `pxM(size, factor = 0.5)`.
- RTL-safe: use `start` / `end` (`marginStart`, `paddingEnd`, `start: 0`), never `left` / `right`.
- Arabic reaches below its line: use the shared `Text`, never `overflow: 'hidden'` on a text. An input with styles of its own spreads `inputAlignment(rt.rtl)` from `@theme/inputAlignment`. Format prices with `formatCurrency`.
- Variants for size and appearance use `variants` plus `styles.useVariants({...})`, called **before** reading `styles`; pass `{}` for defaults.
- Text scaling is capped: the shared `Text` sets `maxFontSizeMultiplier = 1.5`. The user's text size (`useAppTheme().setFontScale`, 0.9 to 1.3, MMKV `app.font-scale`) is baked into `theme.typography`, so size and `lineHeight` already include it and the OS scale comes on top: use `minHeight`/`minWidth`, never a fixed `height`/`width`, around text, and read sizes from `theme.typography`, never a literal.
- A new field takes its outline from `fieldFrame(theme)` in `src/theme/fieldFrame.ts`. A sheet with a list or a footer of its own uses `SheetModal` and `SheetHeader`; screens use `BottomSheet`.
- Name `theme` inside every style that depends on it. A colour computed outside the style keeps its old value when the theme changes.
- `insets.bottom` includes the tab bar where there is one (Home, Profile, Settings). Never add the height of the bar yourself.
- Pass a screen's `Header` to `Screen` (`header={<Header ... />}`), not into its content. Use `preset="list"` around a `PaginatedList`. Pages and rows show no scroll bar; long lists keep theirs.
- Only what floats over content may be glass, and only through `GlassSurface`. Never animate the opacity of glass or of a view around it.
- A plain `View` or `Box` with children whose opacity comes and goes (a disabled state) needs `collapsable={false}`. Without it Android moves the children to another parent at each change, and the app can crash when the screen closes at that moment. A `Pressable` is safe.
- Motion: durations and springs come from `@shared/constants/motion`. Use `useEntrance`, `useShake`, `usePop` or `<Appear />` before writing an animation. Animate only `transform` and `opacity`, never a size. With Reduce Motion the state changes and nothing moves; test that. No `entering`/`exiting` on list rows.
- Drawn animations: `<LottieAnimation />`, or `animation`/`animated` on `EmptyState`/`ErrorState`. Name each fill and stroke in the file after a color token. Never in a list row.
- Pictures: `<Image>` shows its own loading and failure. Give it `retryable` only where the picture is the content, never inside a row or card that is pressed.
- Compose UI from `@shared/components` (`Text`, `Box`, `Row`, `Column`, `Spacer`, `Screen`, `Button`, `TextField`, ...). Raw RN `Text`, `Image`, `Button`, `TextInput` and Touchables are lint errors outside `src/shared/components/**`.

```tsx
// ✅ Button/styles.ts
import { StyleSheet } from 'react-native-unistyles';

export const styles = StyleSheet.create((theme) => ({
  container: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.shapes.control,
    paddingHorizontal: theme.spacing.gutter,
    marginStart: theme.spacing.sm,
    variants: {
      size: {
        sm: { paddingVertical: theme.spacing.xs },
        md: { paddingVertical: theme.spacing.sm },
      },
    },
  },
}));

// ✅ Button.tsx
styles.useVariants({ size });
return <Pressable style={styles.container} />;
```

```tsx
// ❌ color literal, magic number, left/right, inline style, RN StyleSheet
import { StyleSheet } from 'react-native';
const styles = StyleSheet.create({ box: { backgroundColor: '#0a84ff', marginLeft: 13 } });
<View style={{ padding: 8 }} />;
```
