import { readFile, writeFile } from 'node:fs/promises';

import { createOpenApi } from '../src/openapi.ts';

const file = new URL('../openapi.json', import.meta.url);
const fresh = `${JSON.stringify(createOpenApi(), null, 2)}\n`;

if (process.argv.includes('--check')) {
  if ((await readFile(file, 'utf8').catch(() => '')) !== fresh) {
    console.error('openapi.json is out of date. Run `yarn openapi` and commit the file.');
    process.exit(1);
  }
} else {
  await writeFile(file, fresh);
  console.log('Wrote api/openapi.json.');
}
