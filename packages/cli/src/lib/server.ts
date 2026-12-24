import { appendFile, cp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { TempoJson } from '@rn-tempo/contracts';
import { downloadTemplate } from 'giget';

import { CliError } from './errors.ts';
import { isRemoteSource } from './fetch-template.ts';
import { IGNORED_DIRS, pathExists } from './fs-utils.ts';

/** The folder of the server, in this repository and in a project. */
export const SERVER_DIR = 'server';

/** What a checkout holds besides the source: packages, builds, secrets, mail and the local database. */
const LOCAL_NAMES: ReadonlySet<string> = new Set([...IGNORED_DIRS, 'dist', 'coverage', '.env', '.mail', '.media', '.data', '.strapi', '.strapi-updater.json']);

/** Pictures that somebody uploaded to Strapi in a checkout. Git keeps only the empty folder. */
const isUpload = (item: string) => path.basename(path.dirname(item)) === 'uploads' && path.basename(item) !== '.gitkeep';

export type Cms = NonNullable<TempoJson['cms']>;

/** What only a project with Strapi needs, below `server/`. */
const STRAPI_PARTS = ['strapi', 'compose.strapi.yaml', 'docker/strapi.Dockerfile', 'docker/strapi.caddy'];

/** The server is next to the template, so both always have the same version. */
export function serverSource(templateSource: string): string {
  const source = isRemoteSource(templateSource)
    ? templateSource.replace(/\/template(?=#|$)/, `/${SERVER_DIR}`)
    : path.join(path.dirname(templateSource), SERVER_DIR);
  if (source === templateSource) {
    throw new CliError(`There is no server next to ${templateSource}. --with-backend needs a source that ends in /template.`, {
      code: 'SERVER_NOT_FOUND',
    });
  }
  return source;
}

export async function copyLocalServer(source: string, dest: string): Promise<void> {
  await cp(source, dest, {
    recursive: true,
    filter: (item) => item === source || (!LOCAL_NAMES.has(path.basename(item)) && !isUpload(item)),
  });
}

/** Replaces a text that is there once. A template that lost it must fail here, not in the user's project. */
async function replaceOnce(file: string, anchor: string, text: string): Promise<void> {
  const content = await readFile(file, 'utf8');
  if (content.split(anchor).length !== 2) {
    throw new CliError(`${path.basename(file)} has no single ${JSON.stringify(anchor)}, so the server cannot be added.`, {
      code: 'SERVER_CONFIG_ANCHOR',
    });
  }
  await writeFile(file, content.replace(anchor, () => text));
}

const insertAfter = (file: string, anchor: string, text: string) => replaceOnce(file, anchor, anchor + text);

/** The server has its own packages, types, lint rules and tests. Without this the app's tools read it too. */
async function excludeFromApp(dir: string): Promise<void> {
  await insertAfter(path.join(dir, 'tsconfig.json'), '"exclude": [', `"${SERVER_DIR}", `);
  await insertAfter(path.join(dir, 'eslint.config.mjs'), "      'backend',\n", `      '${SERVER_DIR}',\n`);
  await insertAfter(path.join(dir, 'jest.config.js'), 'testPathIgnorePatterns: [', `'<rootDir>/${SERVER_DIR}/', `);
  // Knip finds test files everywhere, whatever `project` says.
  await insertAfter(path.join(dir, 'knip.json'), '"project": ["src/**/*.{ts,tsx}"],\n', `  "ignore": ["${SERVER_DIR}/**"],\n`);
  await appendFile(path.join(dir, '.prettierignore'), `# Has its own Prettier.\n${SERVER_DIR}\n`);
}

/** `yarn server <command>` runs a command of the server from the project folder. */
async function addScript(dir: string): Promise<void> {
  const file = path.join(dir, 'package.json');
  const pkg = JSON.parse(await readFile(file, 'utf8')) as { scripts: Record<string, string> };
  pkg.scripts[SERVER_DIR] = `yarn --cwd ${SERVER_DIR}`;
  await writeFile(file, `${JSON.stringify(pkg, null, 2)}\n`);
}

/** Without a server the app talks to the local backend. With one it talks to that, from the first run. */
async function pointAppAtServer(dir: string): Promise<void> {
  const envFiles = (await readdir(dir)).filter((name) => /^\.env\.[\w-]+$/.test(name));
  for (const name of envFiles) {
    const file = path.join(dir, name);
    await replaceOnce(file, '# The local backend: `yarn backend` in', '# The API in server/: `yarn server dev` in');
    await replaceOnce(file, 'http://192.168.1.20:8555', 'http://192.168.1.20:4000/api/v1');
    await replaceOnce(file, '\nAPI_BASE_URL=http://localhost:8555\n', '\nAPI_BASE_URL=http://localhost:4000/api/v1\n');
  }
}

/** Strapi in place of the portal's content pages: Compose starts it, and the API reads from it. */
async function chooseStrapi(server: string): Promise<void> {
  // Docker Compose reads a file with this name by itself.
  await rename(path.join(server, 'compose.strapi.yaml'), path.join(server, 'compose.override.yaml'));
  await replaceOnce(path.join(server, 'api', '.env.example'), '\nCMS_SOURCE=builtin\n', '\nCMS_SOURCE=strapi\n');
  const portal = '          - { target: portal, file: portal.Dockerfile }\n';
  await insertAfter(
    path.join(server, '.github', 'workflows', 'server-images.yml'),
    portal,
    '          - { target: strapi, file: strapi.Dockerfile, context: server/strapi }\n',
  );
}

export type AddServerOptions = Readonly<{
  dir: string;
  /** Where the template came from, as `fetchTemplate` returned it. */
  templateSource: string;
  /** Move the workflows of the server to the project's `.github/workflows`. */
  workflows: boolean;
  /** Where the team writes content. */
  cms: Cms;
}>;

/** `--with-backend`: puts the server into a project. Run it after the rename, which must not touch it. */
export async function addServer({ dir, templateSource, workflows, cms }: AddServerOptions): Promise<void> {
  const source = serverSource(templateSource);
  const dest = path.join(dir, SERVER_DIR);
  if (isRemoteSource(source)) {
    try {
      await downloadTemplate(source, { dir: dest, force: true, silent: true });
    } catch (error) {
      throw new CliError(`Could not download the server from ${source}: ${error instanceof Error ? error.message : String(error)}`, {
        code: 'SERVER_DOWNLOAD_FAILED',
      });
    }
  } else {
    if (!(await pathExists(path.join(source, 'package.json')))) {
      throw new CliError(`There is no server in ${source}.`, { code: 'SERVER_NOT_FOUND' });
    }
    await copyLocalServer(source, dest);
  }
  if (cms === 'strapi') await chooseStrapi(dest);
  else for (const part of STRAPI_PARTS) await rm(path.join(dest, part), { recursive: true, force: true });
  const github = path.join(dest, '.github');
  if (workflows) {
    await cp(path.join(github, 'workflows'), path.join(dir, '.github', 'workflows'), { recursive: true });
  }
  await rm(github, { recursive: true, force: true });
  await excludeFromApp(dir);
  await addScript(dir);
  await pointAppAtServer(dir);
}
