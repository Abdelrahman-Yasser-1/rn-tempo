import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { icons } from 'lucide-react';
import { expect, it } from 'vitest';

const content = path.resolve(import.meta.dirname, '../../content/docs');

it('every icon of the sidebar is a lucide icon; an unknown name shows none and only logs a line', () => {
  const files = readdirSync(content, { recursive: true, encoding: 'utf8' }).filter((file) => /\.(json|mdx)$/.test(file));
  const names = files.flatMap((file) => {
    const name = /^(?:\s*"icon": "([^"]+)"|icon: (\S+))/m.exec(readFileSync(path.join(content, file), 'utf8'));
    return name ? [{ file, icon: name[1] ?? name[2] }] : [];
  });
  expect(names.length).toBeGreaterThan(10);
  expect(names.filter(({ icon }) => !Object.hasOwn(icons, icon))).toEqual([]);
});
