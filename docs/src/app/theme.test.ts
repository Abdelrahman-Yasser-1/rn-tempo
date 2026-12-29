import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

import { palette } from '../../../template/src/theme/palette';
import { darkColors, lightColors } from '../../../template/src/theme/tokens';

const css = readFileSync('src/app/global.css', 'utf8');

function luminance(hex: string) {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return channel(1) * 0.2126 + channel(3) * 0.7152 + channel(5) * 0.0722;
}

for (const [mode, colors] of Object.entries({
  light: lightColors,
  dark: darkColors,
})) {
  const block = css.split(mode === 'light' ? ':root {' : ':root.dark {')[1]?.split('}')[0] ?? '';
  const roles = Object.fromEntries(
    [...block.matchAll(/--([\w-]+): (#[\da-f]{6});/gi)].map(([, key, value]) => [
      key,
      value.toUpperCase(),
    ]),
  );

  test(`AC-3: ${mode} matches the app`, () => {
    expect(roles).toMatchObject({
      page: colors.background,
      surface: colors.surface,
      'surface-variant': colors.surfaceVariant,
      ink: colors.primary,
      'on-ink': colors.onPrimary,
      'text-secondary': colors.textSecondary,
      border: colors.border,
      link: colors.link,
      accent: colors.accent,
      spark: colors.spark,
      'hero-from': colors.heroFrom,
      'hero-to': colors.heroTo,
      'on-hero': colors.onHero,
      error: colors.error,
    });
  });

  test(`AC-3: ${mode} code has the colours of the other palettes`, () => {
    const { sapphire, amber, orchid } = palette.brands;
    const [string, constant, call] = [sapphire, amber, orchid].map((brand) =>
      mode === 'light' ? brand.light.link : brand.dark.accent,
    );
    expect(roles).toMatchObject({
      'code-string': string,
      'code-constant': constant,
      'code-call': call,
    });
  });

  test(`AC-4: ${mode} text, code, selected rows and hero controls meet AA`, () => {
    expect(css).toContain('--color-fd-primary: var(--ink)');
    expect(css).toContain('--color-fd-primary-foreground: var(--on-ink)');
    expect(css).toContain('color: var(--ink) !important');
    function check(text: string, ground: string) {
      const [low, high] = [text, ground].map(luminance).sort((a, b) => a - b);
      expect((high + 0.05) / (low + 0.05), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const ground of [roles.page, roles.surface, roles['surface-variant']]) {
      for (const text of [roles.ink, roles.link, roles['text-secondary'], roles.error])
        check(text, ground);
    }
    for (const text of ['code-string', 'code-constant', 'code-call'])
      check(roles[text], roles['surface-variant']);
    check(roles.ink, roles['on-ink']);
    check(roles.link, roles['on-ink']);
    for (const ground of [roles['hero-from'], roles['hero-to']]) {
      check(roles['on-hero'], ground);
      check(roles.spark, ground);
    }
  });
}
