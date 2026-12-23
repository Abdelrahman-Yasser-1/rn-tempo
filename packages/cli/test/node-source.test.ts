import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { expect, it } from 'vitest';

const LIB = fileURLToPath(new URL('../src/lib/', import.meta.url));

it('Node loads every library file directly, without a TypeScript compiler', async () => {
  const files = (await readdir(LIB)).filter((file) => file.endsWith('.ts'));
  expect(files).toContain('add-feature.ts');
  const imports = files.map((file) => `await import(${JSON.stringify(pathToFileURL(path.join(LIB, file)).href)});`);
  // --experimental-strip-types is the default since Node 22.18 and still accepted after it.
  await promisify(execFile)(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', imports.join('\n')]);
});
