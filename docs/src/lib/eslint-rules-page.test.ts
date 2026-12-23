import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, describe, expect, it } from 'vitest';

const at = (file: string) => fileURLToPath(new URL(`../../../${file}`, import.meta.url));

const PAGE = at('docs/content/docs/standards/eslint-rules.mdx');
/** Loading every ESLint plugin is slow on a cold disk. */
const TIMEOUT_MS = 300_000;
const folder = mkdtempSync(path.join(tmpdir(), 'rules-docs-'));

type Run = { code: number | string; stderr: string };

/** Runs the generator the way a person does, so its exit code is what is tested. */
function check(out: string): Promise<Run> {
  const script = at('packages/eslint-config/scripts/gen-rules-docs.mjs');
  return new Promise((resolve) => {
    execFile(process.execPath, [script, '--check', '--out', out], (error, _stdout, stderr) => {
      resolve({ code: error?.code ?? 0, stderr });
    });
  });
}

afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe.concurrent('the ESLint rule list', () => {
  it('matches the ESLint config', { timeout: TIMEOUT_MS }, async () => {
    expect(await check(PAGE)).toEqual({ code: 0, stderr: '' });
  });

  it('is reported as stale when a severity differs', { timeout: TIMEOUT_MS }, async () => {
    const stale = path.join(folder, 'stale.mdx');
    const page = readFileSync(PAGE, 'utf8');
    writeFileSync(stale, page.replace(/^(\| .*`eqeqeq`.*\|) error \|/m, '$1 warn |'));
    expect(readFileSync(stale, 'utf8')).not.toBe(page);

    const result = await check(stale);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('is stale');
  });
});
