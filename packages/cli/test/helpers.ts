import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { copyLocalTemplate } from '../src/lib/fetch-template.ts';

const here = path.dirname(fileURLToPath(import.meta.url));

export const TEMPLATE_DIR = path.resolve(here, '../../../template');
export const FIXTURES_DIR = path.join(here, 'fixtures');

/** Creates a temp dir; call the returned `cleanup` in `afterEach`. */
export async function makeTempDir(prefix: string): Promise<{ dir: string; cleanup: () => Promise<void> }> {
  const dir = await mkdtemp(path.join(tmpdir(), `${prefix}-`));
  return { dir, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

/** Copies the real `template/` into `dest`, as the CLI does for a new project. */
export async function copyTemplate(dest: string): Promise<void> {
  await copyLocalTemplate(TEMPLATE_DIR, dest);
}

/** Copies the small fixture project (+ the template's real feature manifests) into `dest`. */
export async function copyFixtureProject(dest: string): Promise<void> {
  await cp(path.join(FIXTURES_DIR, 'project'), dest, { recursive: true });
  await cp(path.join(TEMPLATE_DIR, '.tempo'), path.join(dest, '.tempo'), { recursive: true });
}
