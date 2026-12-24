import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const file = (name: string) => new URL(`../${name}`, import.meta.url);

const example = await readFile(file('.env.example'), 'utf8');
const env = example.replace(/^AUTH_SECRET=$/m, `AUTH_SECRET=${randomBytes(32).toString('hex')}`);

try {
  // `wx` fails when the file exists: an existing secret must survive.
  await writeFile(file('.env'), env, { flag: 'wx', mode: 0o600 });
  console.log('Wrote api/.env with a new AUTH_SECRET.');
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
    throw error;
  }
  console.log('api/.env exists already. Nothing changed.');
}
