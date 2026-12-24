import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { TempoEnv } from '@rn-tempo/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { pathExists } from '../src/lib/fs-utils.ts';
import { addEnv, addGradleFlavor, completeEnv, envScripts, gradleFlavorBlock, iosEnvsScript, listEnvs, removeEnv, removeGradleFlavor } from '../src/lib/env.ts';
import { capitalize, ENV_LISTS } from '../src/lib/env-lists.ts';
import type { Runner } from '../src/lib/pm.ts';
import { readTempoJson } from '../src/lib/tempo-json.ts';
import { copyTemplate, makeTempDir, TEMPLATE_DIR } from './helpers.ts';

const app = { name: 'TempoApp', displayName: 'Tempo', bundleId: 'com.rntempo.app' };

describe('completeEnv', () => {
  it('derives suffix, display name, scheme and badge', () => {
    expect(completeEnv({ name: 'qa' }, app)).toEqual({
      name: 'qa',
      suffix: '.qa',
      displayName: 'Tempo Qa',
      scheme: 'tempo-app-qa',
      badge: 'QA',
    });
    expect(() => completeEnv({ name: 'Bad Name' }, app)).toThrow(/Invalid env name/);
  });
});

describe('gradle flavor blocks', () => {
  it('generates the same text the template uses for staging', async () => {
    const gradle = await readFile(path.join(TEMPLATE_DIR, 'android/app/build.gradle'), 'utf8');
    const block = gradleFlavorBlock({ name: 'staging', suffix: '.staging', displayName: 'Tempo Stg', scheme: 'tempo-staging', badge: 'STG' });
    expect(gradle).toContain(block);
    const prod = gradleFlavorBlock({ name: 'prod', suffix: '', displayName: 'Tempo', scheme: 'tempo', badge: null });
    expect(gradle).toContain(prod);
  });

  it('adds a flavor everywhere and removal restores the original text exactly', async () => {
    const gradle = await readFile(path.join(TEMPLATE_DIR, 'android/app/build.gradle'), 'utf8');
    const qa = completeEnv({ name: 'qa' }, app);
    const added = addGradleFlavor(gradle, qa);
    expect(added).toContain('        qa {');
    expect(added).toContain('qadebug: ".env.qa", qarelease: ".env.qa",');
    expect(added).toContain('"prodDebug", "qaDebug"]');
    expect(addGradleFlavor(added, qa)).toBe(added);
    expect(removeGradleFlavor(added, 'qa')).toBe(gradle);
  });
});

describe('envScripts', () => {
  const [dev, staging, prod] = ['dev', 'staging', 'prod'].map((name) => completeEnv({ name }, app)) as [TempoEnv, TempoEnv, TempoEnv];
  const qa = completeEnv({ name: 'qa', suffix: '.beta' }, app);
  const templateScripts = async () => (JSON.parse(await readFile(path.join(TEMPLATE_DIR, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts;
  const only = (scripts: Record<string, string>, name: string) => Object.fromEntries(Object.entries(scripts).filter(([key]) => key.split(':')[1] === name));

  it('copies the scripts of the first env that has some, with the names of the new env', async () => {
    expect(envScripts(await templateScripts(), [dev, staging, prod], qa, 'TempoApp')).toEqual({
      'android:qa': 'node scripts/android-reverse.mjs --exec react-native run-android --main-activity .MainActivity --mode qaDebug --appIdSuffix beta',
      'android:qa:release': 'node scripts/icons-prune.mjs --exec sh -c "cd android && ./gradlew assembleQaRelease"',
      'android:qa:bundle': 'node scripts/icons-prune.mjs --exec sh -c "cd android && ./gradlew bundleQaRelease"',
      'ios:qa': 'react-native run-ios --scheme TempoApp-Qa --mode Debug-Qa',
      'ios:qa:release': 'node scripts/icons-prune.mjs --exec react-native run-ios --scheme TempoApp-Qa --mode Release-Qa',
      'start:qa': 'yarn assets && react-native start',
    });
  });

  it('turns the scripts of any template env into those of any other', async () => {
    const scripts = await templateScripts();
    for (const from of [dev, staging, prod]) {
      for (const to of [dev, staging, prod]) expect(envScripts(scripts, [from], to, 'TempoApp')).toEqual(only(scripts, to.name));
    }
  });

  it('leaves the app name alone when it contains the env name', () => {
    const run = (name: string, env: string) => ({ [`ios:${env}`]: `react-native run-ios --scheme ${name}-${capitalize(env)} --mode Debug-${capitalize(env)}` });
    for (const name of ['DevTools', 'MyDev', 'Dev']) expect(envScripts(run(name, 'dev'), [dev], qa, name)).toEqual(run(name, 'qa'));
  });

  it('is empty, with a warning from env add, when no env has scripts', async () => {
    const { dir, cleanup } = await makeTempDir('tempo-env-scripts');
    try {
      const file = path.join(dir, 'package.json');
      await writeFile(file, JSON.stringify({ name: 'tempo-app', scripts: { test: 'jest' } }));
      await cp(path.join(TEMPLATE_DIR, '.tempo.json'), path.join(dir, '.tempo.json'));
      const warnings: string[] = [];
      await addEnv(dir, { name: 'qa' }, { skipNative: true, warn: (message) => warnings.push(message) });
      expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ name: 'tempo-app', scripts: { test: 'jest' } });
      expect(warnings).toEqual([expect.stringContaining('package.json')]);
    } finally {
      await cleanup();
    }
  });
});

describe('addEnv / removeEnv', () => {
  let dir = '';
  let cleanup = async () => {};
  const calls: string[] = [];
  const runner: Runner = async (command, args) => {
    calls.push([command, ...args].join(' '));
  };
  beforeEach(async () => {
    ({ dir, cleanup } = await makeTempDir('tempo-env'));
    await copyTemplate(dir);
    calls.length = 0;
  });
  afterEach(async () => cleanup());

  it('adds qa across .tempo.json, gradle, scripts and .env.qa, then runs the native steps', async () => {
    await addEnv(dir, { name: 'qa' }, { runner });
    expect((await listEnvs(dir)).map((env) => env.name)).toEqual(['dev', 'staging', 'prod', 'qa']);
    expect(await readFile(path.join(dir, 'android/app/build.gradle'), 'utf8')).toContain('applicationIdSuffix ".qa"');
    const pkg = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts['android:qa']).toBe('node scripts/android-reverse.mjs --exec react-native run-android --main-activity .MainActivity --mode qaDebug --appIdSuffix qa');
    expect(pkg.scripts['ios:qa']).toBe('react-native run-ios --scheme TempoApp-Qa --mode Debug-Qa');
    expect(pkg.scripts['ios:envs']).toContain('--envs dev:Dev,staging:Staging,prod:Prod,qa:Qa --meta \'{"qa":');
    const envFile = await readFile(path.join(dir, '.env.qa'), 'utf8');
    expect(envFile).toContain('APP_ENV=qa');
    expect(envFile).toContain('DEEP_LINK_SCHEME=tempo-app-qa');
    // The app reads APP_ENV at startup and refuses a name that is not in this list.
    expect(await readFile(path.join(dir, 'src/config/parseEnv.ts'), 'utf8')).toContain("APP_ENV: z.enum(['dev', 'staging', 'prod', 'qa'])");
    expect(calls.at(-1)).toBe('node scripts/native/icons.mjs');
    if (process.platform === 'darwin') expect(calls[0]).toMatch(/^bundle exec ruby scripts\/native\/ios-envs\.rb --project ios\/TempoApp\.xcodeproj/);
    await expect(addEnv(dir, { name: 'qa' }, { runner })).rejects.toThrow(/already exists/);
  });

  it('removes qa again and leaves the project as it was', async () => {
    const before = await readFile(path.join(dir, 'package.json'), 'utf8');
    const lists = ['android/app/build.gradle', ...ENV_LISTS.map(({ file }) => file)];
    const readLists = () => Promise.all(lists.map((file) => readFile(path.join(dir, file), 'utf8')));
    const listsBefore = await readLists();
    await addEnv(dir, { name: 'qa' }, { runner, skipNative: true });
    await removeEnv(dir, 'qa', { runner, skipNative: true });
    expect(JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'))).toEqual(JSON.parse(before));
    expect(await readLists()).toEqual(listsBefore);
    expect(await pathExists(path.join(dir, '.env.qa'))).toBe(false);
    expect((await readTempoJson(dir)).envs).toHaveLength(3);
  });

  it('rejects unknown envs and removing the last one, and leaves no script of a removed env', async () => {
    await expect(removeEnv(dir, 'nope', { skipNative: true })).rejects.toThrow(/does not exist/);
    await removeEnv(dir, 'dev', { skipNative: true });
    await removeEnv(dir, 'staging', { skipNative: true });
    const pkg = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(Object.keys(pkg.scripts).filter((key) => /:(dev|staging)\b/.test(key))).toEqual([]);
    await expect(removeEnv(dir, 'prod', { skipNative: true })).rejects.toThrow(/last env/);
  });

  it('keeps the ios:envs script in sync for the default matrix', async () => {
    const tempo = await readTempoJson(dir);
    const pkg = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(iosEnvsScript(tempo)).toBe(pkg.scripts['ios:envs']);
  });
});
