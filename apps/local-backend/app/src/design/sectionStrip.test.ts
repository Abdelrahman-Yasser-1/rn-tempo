import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/** The section lists that become a strip of tabs below 900 px (UX-10), with the stylesheet that does it. */
const LISTS = [
  ['settings/settings.css', '.settings-nav'],
  ['traffic/traffic.css', '.traffic-sections'],
  ['content/content.css', '.content-sections'],
] as const;

it.each(LISTS)('AC-M23: UX-10 %s turns %s into a row of tabs at the one 900 px breakpoint', (file, selector) => {
  const css = readFileSync(join(__dirname, '..', file), 'utf8');
  const block = css.split('@media (max-width: 899px)').slice(1).join('');
  expect(block, `${file} has no 899px block`).not.toBe('');
  const rule = new RegExp(`\\${selector}\\s*\\{[^}]*display:\\s*flex`);
  expect(block).toMatch(rule);
});
