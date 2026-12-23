import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const at = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));

describe('the shared components page', () => {
  it('lists every shared component once, and nothing else', () => {
    const page = readFileSync(at('docs/content/docs/architecture/components.mdx'), 'utf8');
    const listed = [...page.matchAll(/^\| `(\w+)` \|/gm)].map((match) => match[1]);
    const components = readdirSync(at('template/src/shared/components'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    expect(listed.toSorted()).toEqual(components.toSorted());
  });
});
