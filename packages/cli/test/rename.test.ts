import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { pathExists, walkFiles } from '../src/lib/fs-utils.ts';
import { isValidAppName, isValidBundleId, kebabCase, renameProject, type AppIdentity } from '../src/lib/rename.ts';
import { copyTemplate, makeTempDir, TEMPLATE_DIR } from './helpers.ts';

const FROM: AppIdentity = {
  name: 'TempoApp',
  displayName: 'Tempo',
  bundleId: 'com.rntempo.app',
  envs: {
    dev: { displayName: 'Tempo Dev', scheme: 'tempo-dev' },
    staging: { displayName: 'Tempo Stg', scheme: 'tempo-staging' },
    prod: { displayName: 'Tempo', scheme: 'tempo' },
  },
};

const TO: AppIdentity = {
  name: 'AcmeShop',
  displayName: 'Acme Shop',
  bundleId: 'io.acme.shop',
  envs: {
    dev: { displayName: 'Acme Shop Dev', scheme: 'acme-shop-dev' },
    staging: { displayName: 'Acme Shop Stg', scheme: 'acme-shop-staging' },
    prod: { displayName: 'Acme Shop', scheme: 'acme-shop' },
  },
};

describe('validation helpers', () => {
  it('validates names and bundle ids', () => {
    expect(isValidAppName('MyApp')).toBe(true);
    expect(isValidAppName('my-app')).toBe(false);
    expect(isValidBundleId('com.acme.app')).toBe(true);
    expect(isValidBundleId('acme')).toBe(false);
    expect(kebabCase('AcmeShop')).toBe('acme-shop');
  });
});

describe('renameProject on the real template', () => {
  let dir = '';
  let cleanup = async () => {};
  beforeEach(async () => {
    ({ dir, cleanup } = await makeTempDir('tempo-rename'));
    await copyTemplate(dir);
    await renameProject(dir, FROM, TO);
  });
  afterEach(async () => cleanup());
  const read = (rel: string) => readFile(path.join(dir, rel), 'utf8');

  it('leaves no old identifier in Android, iOS or JS files', async () => {
    const offenders: string[] = [];
    for (const file of await walkFiles(dir)) {
      if (file === '.tempo.json' || file.endsWith('.png')) continue;
      const text = await readFile(path.join(dir, file), 'utf8').catch(() => '');
      if (/TempoApp|com\.rntempo\.app|com\/rntempo\/app/.test(text)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  it('moves Android sources and iOS folders, files and schemes', async () => {
    expect(await pathExists(path.join(dir, 'android/app/src/main/java/io/acme/shop/MainActivity.kt'))).toBe(true);
    expect(await pathExists(path.join(dir, 'android/app/src/main/java/com'))).toBe(false);
    expect(await pathExists(path.join(dir, 'ios/AcmeShop/AppDelegate.swift'))).toBe(true);
    expect(await pathExists(path.join(dir, 'ios/AcmeShop.xcodeproj/xcshareddata/xcschemes/AcmeShop-Dev.xcscheme'))).toBe(true);
    expect(await pathExists(path.join(dir, 'ios/AcmeShop/AcmeShop.entitlements'))).toBe(true);
    expect(await pathExists(path.join(dir, 'ios/TempoApp'))).toBe(false);
  });

  it('rewrites gradle, xcconfig, env, app.json and package.json', async () => {
    const gradle = await read('android/app/build.gradle');
    expect(gradle).toContain('namespace "io.acme.shop"');
    expect(gradle).toContain('applicationIdSuffix ".dev"');
    expect(gradle).toContain('resValue "string", "app_name", "Acme Shop Stg"');
    expect(gradle).toContain('deepLinkScheme: "acme-shop-dev"');
    expect(gradle).toContain('deepLinkScheme: "acme-shop",');
    expect(gradle).toContain('tempoAllowDebugSigning');
    expect(await read('ios/Config/Dev.shared.xcconfig')).toContain('PRODUCT_BUNDLE_IDENTIFIER = io.acme.shop.dev');
    expect(await read('ios/Config/Prod.shared.xcconfig')).toContain('APP_URL_SCHEME = acme-shop');
    const flow = await read('e2e/flows/deeplink-settings.yaml');
    expect(flow).toContain('${LINK_SCHEME || "acme-shop-dev"}');
    expect(flow).toContain('${APP_ID || "io.acme.shop.dev"}');
    expect(JSON.parse(await read('app.json'))).toEqual({ name: 'AcmeShop', displayName: 'Acme Shop' });
    expect(JSON.parse(await read('package.json')).name).toBe('acme-shop');
    expect(await read('package.json')).toContain('--project ios/AcmeShop.xcodeproj --target AcmeShop');
  });

  it('changes only the link scheme in an env file', async () => {
    // `tempo` is also a value of its own there: CMS_PROVIDER=tempo.
    const template = await readFile(path.join(TEMPLATE_DIR, '.env.dev'), 'utf8');
    expect(await read('.env.dev')).toBe(template.replace('DEEP_LINK_SCHEME=tempo-dev', 'DEEP_LINK_SCHEME=acme-shop-dev'));
  });

  it('keeps the contract package scope untouched', async () => {
    expect(await read('package.json')).toContain('@rn-tempo/');
  });
});

describe('an app whose name and display name are the same word', () => {
  const DEMO: AppIdentity = {
    name: 'Demo',
    displayName: 'Demo',
    bundleId: 'io.acme.demo',
    envs: {
      dev: { displayName: 'Demo Dev', scheme: 'demo-dev' },
      staging: { displayName: 'Demo Stg', scheme: 'demo-staging' },
      prod: { displayName: 'Demo', scheme: 'demo' },
    },
  };
  let dir = '';
  let cleanup = async () => {};
  beforeEach(async () => {
    ({ dir, cleanup } = await makeTempDir('tempo-rename-same'));
    await copyTemplate(dir);
    await renameProject(dir, FROM, DEMO);
  });
  afterEach(async () => cleanup());
  const read = (rel: string) => readFile(path.join(dir, rel), 'utf8');

  it('gets the new name in code and the new display name where people see it', async () => {
    await renameProject(dir, DEMO, TO);
    expect(JSON.parse(await read('app.json'))).toEqual({ name: 'AcmeShop', displayName: 'Acme Shop' });
    expect(await read('package.json')).toContain('--project ios/AcmeShop.xcodeproj --target AcmeShop');
    const gradle = await read('android/app/build.gradle');
    for (const label of ['Acme Shop Dev', 'Acme Shop Stg', 'Acme Shop']) {
      expect(gradle).toContain(`resValue "string", "app_name", "${label}"`);
    }
    expect(await read('ios/Config/Dev.shared.xcconfig')).toContain('APP_DISPLAY_NAME = Acme Shop Dev\n');
    expect(await read('ios/Config/Prod.shared.xcconfig')).toContain('APP_DISPLAY_NAME = Acme Shop\n');
    expect(await read('scripts/native/ios-envs.rb')).toContain("'prod' => { display_name: 'Acme Shop',");
    // A space here means that a display name landed in an identifier.
    expect(await read('ios/AcmeShop.xcodeproj/project.pbxproj')).not.toContain('Acme Shop');
  });

  it('changes only what people see when only the display name changes', async () => {
    const pbxproj = await read('ios/Demo.xcodeproj/project.pbxproj');
    const { rewrittenFiles, movedPaths } = await renameProject(dir, DEMO, {
      ...DEMO,
      displayName: 'Demo Shop',
      envs: {
        dev: { displayName: 'Demo Shop Dev', scheme: 'demo-dev' },
        staging: { displayName: 'Demo Shop Stg', scheme: 'demo-staging' },
        prod: { displayName: 'Demo Shop', scheme: 'demo' },
      },
    });
    expect(movedPaths).toEqual([]);
    expect([...rewrittenFiles].sort()).toEqual([
      'android/app/build.gradle',
      'app.json',
      'ios/Config/Dev.shared.xcconfig',
      'ios/Config/Prod.shared.xcconfig',
      'ios/Config/Staging.shared.xcconfig',
      'scripts/native/ios-envs.rb',
    ]);
    expect(JSON.parse(await read('app.json'))).toEqual({ name: 'Demo', displayName: 'Demo Shop' });
    const gradle = await read('android/app/build.gradle');
    for (const label of ['Demo Shop Dev', 'Demo Shop Stg', 'Demo Shop']) {
      expect(gradle).toContain(`resValue "string", "app_name", "${label}"`);
    }
    expect(await read('ios/Config/Dev.shared.xcconfig')).toContain('APP_DISPLAY_NAME = Demo Shop Dev\n');
    expect(await read('ios/Demo.xcodeproj/project.pbxproj')).toBe(pbxproj);
  });
});
