import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

it.each([
  ['content/TablesScreen.tsx', 'content-scroll'],
  ['content/ContentEntries.tsx', 'content-scroll'],
  ['content/UsersScreen.tsx', 'users-table-scroll'],
  ['traffic/LiveRequests.tsx', 'traffic-table-wrap'],
])('AC-M23: UX-13 %s marks its wide table box (%s) as a horizontal scroller', (file, box) => {
  expect(read(file)).toMatch(new RegExp(`className="${box}" data-scroll-x`));
});

it('AC-M23: UX-13 a horizontal scroller holds its first column and fades its edge', () => {
  const css = read('styles.css');
  expect(css).toMatch(/\[data-scroll-x\][^{]*\{[^}]*overflow-x:\s*auto/);
  expect(css).toMatch(/:where\(th, td\):first-child\s*\{[^}]*position:\s*sticky/);
});

it('AC-M23: UX-12 below 1280 px the sheet shows Back and hides the ✕; wider, the ✕ and no Back', () => {
  const css = read('content/content.css');
  expect(css).toMatch(/\.content-back\s*\{[^}]*display:\s*none/);
  expect(css).toMatch(/@media \(max-width: 1279px\)\s*\{[^@]*\.content-record \.content-back\s*\{[^}]*display:\s*inline-flex[^@]*\.content-record \.content-close\s*\{[^}]*display:\s*none/);
});
