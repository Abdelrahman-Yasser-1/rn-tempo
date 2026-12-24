import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createProject, identityOf, type CreateOptions } from '../src/lib/create.ts';
import { pathExists, walkFiles } from '../src/lib/fs-utils.ts';
import type { Runner } from '../src/lib/pm.ts';
import { renameProject } from '../src/lib/rename.ts';
import { copyLocalServer, serverSource } from '../src/lib/server.ts';
import { readTempoJson } from '../src/lib/tempo-json.ts';
import { makeTempDir, TEMPLATE_DIR } from './helpers.ts';

let root = '';
let cleanup = async () => {};
const calls: string[] = [];
const runner: Runner = async (command, args, options) => {
  calls.push(`${path.basename(options.cwd)}: ${[command, ...args].join(' ')}`);
};
beforeEach(async () => {
  ({ dir: root, cleanup } = await makeTempDir('tempo-server'));
  calls.length = 0;
});
afterEach(async () => cleanup());

const options = (overrides: Partial<CreateOptions>): CreateOptions => ({
  dir: path.join(root, 'AcmeShop'),
  cwd: root,
  name: 'AcmeShop',
  displayName: 'Acme Shop',
  bundleId: 'io.acme.shop',
  envs: [{ name: 'dev' }, { name: 'staging' }, { name: 'prod' }],
  features: ['ci-github'],
  template: TEMPLATE_DIR,
  cliVersion: '0.0.0',
  git: false,
  install: false,
  runner,
  ...overrides,
});

const read = (file: string) => readFile(path.join(root, 'AcmeShop', file), 'utf8');

describe('serverSource', () => {
  it('finds the server next to the template, at the same version', () => {
    expect(serverSource('gh:owner/rn-tempo/template#v1.2.3')).toBe('gh:owner/rn-tempo/server#v1.2.3');
    expect(serverSource('gh:owner/fork/template')).toBe('gh:owner/fork/server');
    expect(serverSource(path.join(path.sep, 'repo', 'template'))).toBe(path.join(path.sep, 'repo', 'server'));
  });

  it('refuses a source that cannot have one', () => {
    expect(() => serverSource('gh:owner/only-an-app')).toThrow(/no server/);
  });
});

describe('copyLocalServer', () => {
  it('leaves secrets, mail, data and build output behind', async () => {
    const source = path.join(root, 'server');
    const files = ['package.json', 'api/.env.example', 'api/src/app.ts', 'strapi/public/uploads/.gitkeep'];
    const local = ['api/.env', 'api/.mail/1.txt', 'api/.media/1.png', 'api/.data/db', 'api/dist/server.mjs', 'api/coverage/a', 'node_modules/a/b.js', '.yarn/state.gz', 'strapi/.env', 'strapi/.strapi/client/app.js', 'strapi/public/uploads/me.jpg'];
    for (const file of [...files, ...local]) {
      await mkdir(path.dirname(path.join(source, file)), { recursive: true });
      await writeFile(path.join(source, file), 'x');
    }
    const dest = path.join(root, 'copy');
    await copyLocalServer(source, dest);
    expect((await walkFiles(dest)).sort()).toEqual([...files].sort());
    for (const file of local) expect(await pathExists(path.join(dest, file)), file).toBe(false);
  });
});

describe('createProject --with-backend', () => {
  it('AC-B-12: adds the server and keeps it away from the tools of the app', async () => {
    const result = await createProject(options({ backend: true }));
    expect((await readTempoJson(result.dir)).backend).toBe(true);
    for (const file of ['server/package.json', 'server/yarn.lock', 'server/compose.yaml', 'server/api/src/app.ts', 'server/api/.env.example']) {
      expect(await pathExists(path.join(result.dir, file)), file).toBe(true);
    }
    expect(await pathExists(path.join(result.dir, 'server/api/.env'))).toBe(false);
    expect((await readTempoJson(result.dir)).cms).toBe('builtin');
    expect(await read('server/api/.env.example')).toMatch(/^CMS_SOURCE=builtin$/m);
    expect(await read('.github/workflows/server-images.yml')).not.toMatch(/target: strapi/);
    // Strapi is hundreds of packages. Nobody gets it without asking for it.
    expect(await pathExists(path.join(result.dir, 'server/strapi'))).toBe(false);
    expect(await pathExists(path.join(result.dir, 'server/compose.strapi.yaml'))).toBe(false);
    expect((await readdir(path.join(result.dir, 'server/docker'))).filter((name) => name.includes('strapi'))).toEqual([]);

    expect(JSON.parse(await read('package.json')).scripts.server).toBe('yarn --cwd server');
    expect(await read('tsconfig.json')).toMatch(/"exclude": \[.*"server".*\]/);
    expect(await read('.prettierignore')).toMatch(/^server$/m);
    expect(await read('eslint.config.mjs')).toContain("'server',");
    expect(await read('jest.config.js')).toContain("'<rootDir>/server/'");
    expect(JSON.parse(await read('knip.json')).ignore).toEqual(['server/**']);
  });

  it('lets the app talk to the server from the first run, in every environment', async () => {
    await createProject(options({ backend: true, envs: [{ name: 'dev' }, { name: 'qa' }, { name: 'prod' }] }));
    for (const file of ['.env.dev', '.env.qa', '.env.example']) {
      const env = await read(file);
      expect(env, file).toMatch(/^API_BASE_URL=http:\/\/localhost:4000\/api\/v1$/m);
      expect(env, file).toContain('`yarn server dev`');
      expect(env, file).toContain('for example http://192.168.1.20:4000/api/v1.');
      expect(env, file).not.toMatch(/yarn backend|8555/);
    }
  });

  it('AC-B-13: --cms strapi adds Strapi, ready for Compose and for the API', async () => {
    const result = await createProject(options({ backend: true, cms: 'strapi' }));
    expect(await readTempoJson(result.dir)).toMatchObject({ backend: true, cms: 'strapi' });
    for (const file of ['strapi/package.json', 'strapi/yarn.lock', 'docker/strapi.Dockerfile', 'docker/strapi.caddy', 'compose.override.yaml']) {
      expect(await pathExists(path.join(result.dir, 'server', file)), file).toBe(true);
    }
    expect(await pathExists(path.join(result.dir, 'server/compose.strapi.yaml'))).toBe(false);
    expect(await read('server/api/.env.example')).toMatch(/^CMS_SOURCE=strapi$/m);
    expect(await read('.github/workflows/server-images.yml')).toContain('{ target: strapi, file: strapi.Dockerfile, context: server/strapi }');
  });

  it('puts the workflows where GitHub finds them, and only with ci-github', async () => {
    const result = await createProject(options({ backend: true }));
    expect(await pathExists(path.join(result.dir, '.github/workflows/server.yml'))).toBe(true);
    expect(await pathExists(path.join(result.dir, 'server/.github'))).toBe(false);

    const without = await createProject(options({ dir: path.join(root, 'Second'), backend: true, features: [] }));
    expect(await pathExists(path.join(without.dir, '.github/workflows/server.yml'))).toBe(false);
    expect(await pathExists(path.join(without.dir, 'server/.github'))).toBe(false);
  });

  it('installs the packages of the server too', async () => {
    await createProject(options({ backend: true, install: true }));
    expect(calls).toContain('server: yarn install');
  });

  it('keeps the server as it is when the project is renamed later', async () => {
    // The server says "demo data" and seedDemo, so this name is the one that would do damage.
    const result = await createProject(options({ name: 'Demo', displayName: 'Demo', bundleId: 'io.acme.demo', backend: true }));
    const files = (await readdir(path.join(result.dir, 'server'), { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .sort();
    const contents = () => Promise.all(files.map((file) => readFile(file, 'utf8')));
    const before = await contents();
    const from = identityOf(await readTempoJson(result.dir));
    await renameProject(result.dir, from, { ...from, name: 'AcmeShop', displayName: 'Acme Shop', bundleId: 'io.acme.shop' });
    expect(await contents()).toEqual(before);
    expect((await read('app.json')).includes('Demo')).toBe(false);
  });

  it('leaves no trace without the option', async () => {
    const result = await createProject(options({}));
    expect((await readTempoJson(result.dir)).backend).toBeUndefined();
    expect((await readTempoJson(result.dir)).cms).toBeUndefined();
    expect(await pathExists(path.join(result.dir, 'server'))).toBe(false);
    expect(await pathExists(path.join(result.dir, '.github/workflows/server.yml'))).toBe(false);
    expect(JSON.parse(await read('package.json')).scripts.server).toBeUndefined();
    expect(await read('.env.dev')).toMatch(/^API_BASE_URL=http:\/\/localhost:8555$/m);
    for (const file of ['tsconfig.json', '.prettierignore', 'eslint.config.mjs', 'jest.config.js', 'knip.json']) {
      expect(await read(file), file).not.toMatch(/['"/]server['"/]|^server$/m);
    }
  });
});
