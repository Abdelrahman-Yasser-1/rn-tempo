// @vitest-environment node

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { expect, it } from 'vitest';

const app = fileURLToPath(new URL('../../../template/src/shared/utils', import.meta.url));

// The preview has to read Markdown exactly like the app. In your own project the two may differ, and the
// app may not have this file at all.
it.runIf(existsSync(app)).each(['markdown.ts', 'markdownInline.ts'])(
  'reads Markdown with the same %s as the app',
  async (name) => {
    const theirs = await readFile(`${app}/${name}`, 'utf8');
    const ours = await readFile(new URL(`../src/shared/markdown/${name}`, import.meta.url), 'utf8');
    expect(ours).toBe(theirs.replaceAll("'./markdownInline'", "'./markdownInline.ts'"));
  },
);
