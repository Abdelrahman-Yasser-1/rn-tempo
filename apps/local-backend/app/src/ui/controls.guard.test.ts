import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name) ? [path] : [];
  });
}

describe('native form controls', () => {
  it('AC-M5: no screen draws a raw radio, checkbox or file input outside ui/controls.tsx', () => {
    const offenders = sources(SRC)
      .filter((path) => relative(SRC, path) !== join('ui', 'controls.tsx'))
      .filter((path) => /type=(?:"|'|\{['"`])(?:radio|checkbox|file)\b/.test(readFileSync(path, 'utf8')))
      .map((path) => relative(SRC, path));
    expect(offenders).toEqual([]);
  });
});
