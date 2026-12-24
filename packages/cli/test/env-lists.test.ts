import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { TempoJson } from '@rn-tempo/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { completeEnv } from '../src/lib/env.ts';
import { ENV_LISTS, syncEnvLists } from '../src/lib/env-lists.ts';
import { pathExists } from '../src/lib/fs-utils.ts';
import { readTempoJson } from '../src/lib/tempo-json.ts';
import { makeTempDir, TEMPLATE_DIR } from './helpers.ts';

const PARSE_ENV = 'src/config/parseEnv.ts';
const DEBUG_MENU = 'src/features/debug/screens/DebugMenuScreen/DebugMenuScreen.tsx';
const PODFILE = 'ios/Podfile';
const FASTFILE = 'fastlane/Fastfile';
const BUILD_YML = '.github/workflows/build.yml';

describe('syncEnvLists', () => {
  let dir = '';
  let cleanup = async () => {};
  let tempo: TempoJson;
  let warnings: string[] = [];
  const original = new Map<string, string>();
  const read = (rel: string) => readFile(path.join(dir, rel), 'utf8');
  const sync = (envs: TempoJson['envs']) => syncEnvLists(dir, { ...tempo, envs }, (message) => warnings.push(message));
  const without = (name: string) => tempo.envs.filter((env) => env.name !== name);

  beforeEach(async () => {
    ({ dir, cleanup } = await makeTempDir('tempo-env-lists'));
    tempo = await readTempoJson(TEMPLATE_DIR);
    warnings = [];
    for (const { file } of ENV_LISTS) {
      original.set(file, await readFile(path.join(TEMPLATE_DIR, file), 'utf8'));
      await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
      await writeFile(path.join(dir, file), original.get(file)!);
    }
  });
  afterEach(async () => cleanup());

  it('covers every file, and leaves the template as it is for the default envs', async () => {
    expect(ENV_LISTS.map(({ file }) => file).sort()).toEqual([PARSE_ENV, DEBUG_MENU, PODFILE, FASTFILE, BUILD_YML].sort());
    await sync(tempo.envs);
    for (const [file, text] of original) expect(await read(file)).toBe(text);
    expect(warnings).toEqual([]);
  });

  it('adds a custom env to every list, once, and removes it without a trace', async () => {
    const envs = [...tempo.envs, { ...completeEnv({ name: 'qa', suffix: '.beta' }, tempo.app) }];
    await sync(envs);
    await sync(envs);
    expect(await read(PARSE_ENV)).toContain("    APP_ENV: z.enum(['dev', 'staging', 'prod', 'qa']),\n");
    expect(await read(DEBUG_MENU)).toContain("  prod: '',\n  qa: '.beta',\n};");
    expect(await read(PODFILE)).toContain(
      "        'Debug-Prod' => :debug, 'Release-Prod' => :release,\n        'Debug-Qa' => :debug, 'Release-Qa' => :release\nprepare",
    );
    expect(await read(FASTFILE)).toContain(
      "  'prod' => { flavor: 'Prod', bundle_id: 'com.rntempo.app' },\n  'qa' => { flavor: 'Qa', bundle_id: 'com.rntempo.app.beta' }\n}.freeze",
    );
    expect(await read(BUILD_YML)).toContain('        options: [dev, staging, prod, qa]\n        default: dev\n');

    await sync(tempo.envs);
    for (const [file, text] of original) expect(await read(file)).toBe(text);
    expect(warnings).toEqual([]);
  });

  it('gives a custom env its own CI secrets instead of the staging ones', async () => {
    await sync([...tempo.envs, completeEnv({ name: 'qa' }, tempo.app)]);
    const text = await read(BUILD_YML);
    const chosen = "env.APP_ENV == 'prod' && secrets.ENV_FILE_PROD || env.APP_ENV == 'qa' && secrets.ENV_FILE_QA || secrets.ENV_FILE_STAGING }}";
    expect(text.split(chosen)).toHaveLength(3); // Android and iOS
    expect(text).toContain("env.APP_ENV == 'qa' && secrets.FIREBASE_ANDROID_QA || secrets.FIREBASE_ANDROID_STAGING }}");
    expect(text).toContain("env.APP_ENV == 'qa' && secrets.FIREBASE_IOS_QA || secrets.FIREBASE_IOS_STAGING }}");
  });

  it('removes a built-in env, except where the template code needs its name', async () => {
    await sync(without('prod'));
    expect(await read(PARSE_ENV)).toContain("APP_ENV: z.enum(['dev', 'staging']),");
    expect(await read(PODFILE)).toContain("'Release-Staging' => :release\nprepare");
    expect(await read(FASTFILE)).toContain("bundle_id: 'com.rntempo.app.staging' }\n}.freeze");
    // AppEnv always holds the built-in names, so a Record over it needs all three.
    expect(await read(DEBUG_MENU)).toBe(original.get(DEBUG_MENU));
  });

  it('moves the default of the CI input when that env is gone', async () => {
    await sync(without('dev'));
    expect(await read(BUILD_YML)).toContain('        options: [staging, prod]\n        default: staging\n');
  });

  it('keeps what the project changed in an entry', async () => {
    const mine = "  'dev' => { flavor: 'Dev', bundle_id: 'com.rntempo.app.dev', team: 'X' }, # ours\n";
    await writeFile(path.join(dir, FASTFILE), original.get(FASTFILE)!.replace(/^ {2}'dev' => .*\n/m, mine));
    await sync(without('staging').concat(completeEnv({ name: 'qa' }, tempo.app)));
    expect(await read(FASTFILE)).toContain(mine);
  });

  it('skips a file that is gone, and warns about a list it does not recognise', async () => {
    await cleanup();
    await mkdir(path.join(dir, 'fastlane'), { recursive: true });
    await writeFile(path.join(dir, FASTFILE), 'ENVS = load_envs\n');
    await sync([...tempo.envs, completeEnv({ name: 'qa' }, tempo.app)]);
    expect(await pathExists(path.join(dir, PODFILE))).toBe(false);
    expect(await read(FASTFILE)).toBe('ENVS = load_envs\n');
    expect(warnings).toEqual([expect.stringContaining(FASTFILE)]);
  });
});
