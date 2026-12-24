import { randomBytes } from 'node:crypto';
import { access, readFile, writeFile } from 'node:fs/promises';

const file = (name: string) => new URL(`../../${name}`, import.meta.url);
const secret = () => randomBytes(32).toString('hex');
const exists = (name: string) =>
  access(file(name)).then(
    () => true,
    () => false,
  );

/** Gives every secret in the example that has no value a random one. */
async function write(folder: string, secrets: RegExp, given: Readonly<Record<string, string>>) {
  const name = `${folder}/.env`;
  const example = await readFile(file(`${folder}/.env.example`), 'utf8');
  const env = example.replace(secrets, (line, key: string) => line + (given[key] ?? secret()));
  try {
    // `wx` fails when the file exists: an existing secret must survive.
    await writeFile(file(name), env, { flag: 'wx', mode: 0o600 });
    console.log(`Wrote ${name} with new secrets.`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
      throw error;
    }
    console.log(`${name} exists already. Nothing changed.`);
  }
}

const STRAPI_TOKEN = /^STRAPI_TOKEN=(.*)$/m;

/** The token that both sides know. One of them may be older than the other. */
async function findToken(): Promise<string> {
  for (const name of ['api/.env', 'strapi/.env']) {
    const token =
      (await exists(name)) && STRAPI_TOKEN.exec(await readFile(file(name), 'utf8'))?.[1];
    if (token) {
      return token;
    }
  }
  return secret();
}

const token = await findToken();
await write('api', /^(AUTH_SECRET|PORTAL_SECRET|STRAPI_TOKEN)=$/gm, { STRAPI_TOKEN: token });

// Only in a project that uses Strapi.
if (await exists('strapi/.env.example')) {
  await write('strapi', /^([A-Z_]+)=$/gm, {
    STRAPI_TOKEN: token,
    APP_KEYS: `${secret()},${secret()}`,
  });
  const env = await readFile(file('api/.env'), 'utf8');
  if (!STRAPI_TOKEN.exec(env)?.[1]) {
    // Written before the project had Strapi.
    const line = `STRAPI_TOKEN=${token}`;
    const next = STRAPI_TOKEN.test(env) ? env.replace(STRAPI_TOKEN, line) : `${env}\n${line}\n`;
    await writeFile(file('api/.env'), next);
    console.log('Added STRAPI_TOKEN to api/.env.');
  }
}
