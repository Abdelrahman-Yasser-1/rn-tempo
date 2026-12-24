// @vitest-environment node

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, it } from 'vitest';

type Colors = Record<string, string>;
type Tokens = {
  lightColors: Colors;
  darkColors: Colors;
  spacing: Record<string, number>;
  radii: Record<string, number>;
};

const inThisRepository = fileURLToPath(new URL('../../../template/src', import.meta.url));
const isTemplate = existsSync(inThisRepository);
const app = isTemplate ? inThisRepository : fileURLToPath(new URL('../../../src', import.meta.url));

const name = (key: string) => key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const lines = (values: Record<string, string | number>, indent: string, prefix = '', unit = '') =>
  Object.entries(values)
    .map(([key, value]) => `${indent}--${prefix}${name(key)}: ${value}${value === 0 ? '' : unit};`)
    .join('\n');

// In your own project this is not a check: the portal may look different from the app. `yarn theme`
// takes the colours over again.
it.runIf(isTemplate || process.env['THEME'])('has the colours of the app', async () => {
  const file = `${app}/theme/tokens.ts`;
  const { lightColors, darkColors, spacing, radii } = (await import(file)) as Tokens;
  const lower = (colors: Colors) =>
    Object.fromEntries(Object.entries(colors).map(([key, value]) => [key, value.toLowerCase()]));
  await expect(`/* Made from the theme of the app by \`yarn workspace portal theme\`. Do not edit. */
:root {
${lines(lower(lightColors), '  ')}
${lines(spacing, '  ', 'space-', 'px')}
${lines(radii, '  ', 'radius-', 'px')}
}

@media (prefers-color-scheme: dark) {
  :root {
${lines(lower(darkColors), '    ')}
  }
}
`).toMatchFileSnapshot('../src/shared/styles/tokens.css');
});
