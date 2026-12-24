import { execFile } from 'node:child_process';
import { symlink } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

import type { FeatureManifest } from '@rn-tempo/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createProject } from '../src/lib/create.ts';
import { loadManifests } from '../src/lib/manifest.ts';
import { makeTempDir, TEMPLATE_DIR } from './helpers.ts';

const run = promisify(execFile);

/** Runs a tool from the template's own node_modules in `dir`; returns its output when it fails. */
async function failureOf(dir: string, bin: string, args: string[]): Promise<string> {
  try {
    await run(process.execPath, [path.join(dir, 'node_modules', bin), ...args], { cwd: dir, maxBuffer: 64 * 1024 * 1024 });
    return '';
  } catch (error) {
    const { stdout = '', stderr = '' } = error as { stdout?: string; stderr?: string };
    return `${bin} failed:\n${stdout}${stderr}`;
  }
}

// `feature add` restoring every byte proves that removal is reversible, not that the project left
// behind works: an import on the wrong side of a module marker passes that test and fails here.
// Needs the template's installed dependencies, so it runs only with `yarn test:e2e` (TEMPO_E2E=1).
//
// One name is long and one is short: a name as long as TempoApp hides code that is only right for
// that length.
describe.skipIf(process.env.TEMPO_E2E !== '1').concurrent.each([
  {
    label: 'the default modules',
    name: 'GreenValleyDeliveries',
    displayName: 'Green Valley Deliveries',
    bundleId: 'com.greenvalleydeliveries.customer',
    isPicked: (manifest: FeatureManifest) => manifest.defaultEnabled,
  },
  { label: 'no optional module', name: 'Go', displayName: 'Go', bundleId: 'io.go', isPicked: () => false },
])('a new project with $label', { timeout: 600_000 }, ({ name, displayName, bundleId, isPicked }) => {
  let dir = '';
  let cleanup = async () => {};

  beforeAll(async () => {
    const temp = await makeTempDir('tempo-generated');
    cleanup = temp.cleanup;
    const manifests = await loadManifests(TEMPLATE_DIR);
    const project = await createProject({
      dir: path.join(temp.dir, name),
      cwd: temp.dir,
      name,
      displayName,
      bundleId,
      envs: [{ name: 'dev' }, { name: 'staging' }, { name: 'prod' }],
      features: [...manifests.values()].filter(isPicked).map((manifest) => manifest.name),
      template: TEMPLATE_DIR,
      cliVersion: '0.0.0',
      git: false,
      install: false,
    });
    dir = project.dir;
    await symlink(path.join(TEMPLATE_DIR, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
    // The create command does the same after the install.
    expect(await failureOf(dir, 'prettier/bin/prettier.cjs', ['--write', '.'])).toBe('');
  }, 300_000);
  afterAll(async () => cleanup());

  it.concurrent.each([
    ['typechecks', 'typescript/bin/tsc', ['--noEmit']],
    ['has no lint error', 'eslint/bin/eslint.js', ['src', 'index.js', '--max-warnings=0']],
    ['has no unused or missing package', 'knip/bin/knip.js', []],
    ['has no unused translation', 'i18next-cli/dist/esm/cli.js', ['extract', '--ci']],
  ])('%s', async (_name, bin, args) => {
    expect(await failureOf(dir, bin, args)).toBe('');
  });
});
