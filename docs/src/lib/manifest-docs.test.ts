import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test } from 'vitest';

const repo = path.resolve(import.meta.dirname, '../../..');
const manifests = path.join(repo, 'template/.tempo/features');

// The CLI prints this link after `tempo feature add`, so it has to open a page.
test.each(readdirSync(manifests))('the docs link of %s opens a page', (file) => {
  const { docs } = JSON.parse(readFileSync(path.join(manifests, file), 'utf8')) as { docs: string };
  const page = path.join(repo, 'docs/content', docs);

  expect(existsSync(`${page}.mdx`) || existsSync(path.join(page, 'index.mdx')), docs).toBe(true);
});
