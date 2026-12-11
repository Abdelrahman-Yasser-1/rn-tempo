import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { BRAND, LEGACY } from '../src/brand.ts';

const root = resolve(import.meta.dirname, '../..');
const script = join(root, 'scripts/brand.mjs');
const temps: string[] = [];
const targets = ['engine/schemas/backend.schema.json', 'engine/package.json', 'app/package.json', 'app/src-tauri/tauri.conf.json', 'app/src-tauri/tauri.macos.conf.json', 'app/src-tauri/Cargo.toml', 'app/src-tauri/src/main.rs', 'app/index.html', 'docker/Dockerfile', 'docker/compose.yaml', 'docker/smoke.sh', 'docker/Caddyfile', 'docker/Caddyfile.lan'];
const generated = ['engine/src/brand.ts', 'app/src/brand.ts', 'app/src-tauri/src/brand.rs'];
const read = (dir: string, file: string): string => readFileSync(join(dir, file), 'utf8');
const json = (dir: string, file: string): Record<string, unknown> => JSON.parse(read(dir, file)) as Record<string, unknown>;
function run(dir: string, ...args: string[]) {
  return spawnSync(process.execPath, [script, '--root', dir, ...args], { encoding: 'utf8' });
}
function fixture(): string {
  const dir = mkdtempSync(join(tmpdir(), 'brand-'));
  temps.push(dir);
  for (const file of ['brand.json', 'brand.schema.json', 'brand.retired-exemptions.json', ...targets]) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    cpSync(join(root, file), join(dir, file));
  }
  writeFileSync(join(dir, 'brand.allowlist.json'), '[]\n');
  return dir;
}
function edit(dir: string, change: (brand: Record<string, Record<string, unknown>>) => void): void {
  const brand = JSON.parse(read(dir, 'brand.json')) as Record<string, Record<string, unknown>>;
  change(brand);
  writeFileSync(join(dir, 'dummy.json'), JSON.stringify(brand));
}
afterEach(() => { for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true }); });

describe('T17.B0 branding infrastructure', () => {
  it('AC-1: checked-in outputs and literal allowlist are current', () => {
    const result = run(root, '--check');
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });

  it('AC-2: applies a dummy rename without changing frozen identifiers and is idempotent', () => {
    const dir = fixture();
    edit(dir, (brand) => {
      Object.assign(brand.product!, { name: 'Acme Stubs', shortName: 'Acme', htmlTitle: 'Acme Stubs', description: 'Acme description', appDescription: 'Acme desktop', cargoDescription: 'Acme native', tagline: 'Acme engine', docsTitle: 'Acme docs', webTitle: 'Acme web', teamServerTitle: 'Acme server', templateAppName: 'Acme template' });
      Object.assign(brand.tauri!, { productName: 'Acme Stubs', windowTitle: 'Acme window', sidecar: 'acme-engine', trayTooltip: 'Acme tray', authors: 'Acme team', shortDescription: 'Acme app' });
      Object.assign(brand.packages!, { engine: '@acme/stubs', app: '@acme/app', cargoPackage: 'acme-app', cargoLib: 'acme_app_lib', cliBin: 'acme-stubs', cliBinAliases: ['acme-alias'], cliUsageName: 'acme-engine', keywords: ['acme'], repositoryUrl: 'git+https://example.com/acme.git', engineDirectory: 'acme/engine' });
      Object.assign(brand.docker!, { image: 'acme-stubs', project: 'acme-team', service: 'acme', ociTitle: 'Acme server', sourceUrl: 'https://example.com/acme' });
      Object.assign(brand.ci!, { workflowName: 'Acme app', dmgArtifactName: 'acme-dmg', commitScope: 'acme' });
    });
    const result = run(dir, '--apply', '--brand', 'dummy.json');
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(json(dir, 'engine/package.json')).toMatchObject({ name: '@acme/stubs', description: 'Acme Stubs: Acme engine', keywords: ['acme'], repository: { url: 'git+https://example.com/acme.git', directory: 'acme/engine' }, bin: { 'acme-stubs': 'dist/cli.mjs', 'acme-alias': 'dist/cli.mjs' } });
    expect(json(dir, 'engine/package.json').scripts).toEqual(json(root, 'engine/package.json').scripts);
    expect(json(dir, 'app/package.json')).toMatchObject({ name: '@acme/app', description: 'Acme desktop' });
    expect(json(dir, 'app/src-tauri/tauri.conf.json')).toMatchObject({ productName: 'Acme Stubs', identifier: 'dev.rntempo.localbackend', app: { windows: [{ label: 'main', title: 'Acme window' }] }, bundle: { externalBin: ['binaries/acme-engine'] } });
    expect(json(dir, 'app/src-tauri/tauri.macos.conf.json')).toMatchObject({ app: { windows: [{ label: 'main', title: 'Acme window', titleBarStyle: 'Overlay' }] } });
    expect(read(dir, 'app/src-tauri/Cargo.toml')).toContain('name = "acme-app"');
    expect(read(dir, 'app/src-tauri/Cargo.toml')).toContain('name = "acme_app_lib"');
    expect(read(dir, 'app/src-tauri/src/main.rs')).toContain('acme_app_lib::run();');
    expect(read(dir, 'app/index.html')).toContain('<title>Acme Stubs</title>');
    for (const file of generated) expect(read(dir, file)).toContain('Acme Stubs');
    for (const file of generated.slice(0, 2)) {
      const module = parseGeneratedLegacy(read(dir, file));
      expect(module).toEqual(json(root, 'brand.json').legacy);
    }
    expect(read(dir, generated[2]!).slice(read(dir, generated[2]!).indexOf('pub const LEGACY_'))).toBe(read(root, generated[2]!).slice(read(root, generated[2]!).indexOf('pub const LEGACY_')));
    expect(read(dir, 'docker/Dockerfile')).toContain('org.opencontainers.image.title="Acme server"');
    expect(read(dir, 'docker/Dockerfile')).toContain('ENTRYPOINT ["acme-stubs"]');
    expect(read(dir, 'docker/Dockerfile')).toContain('/usr/local/bin/acme-stubs');
    expect(read(dir, 'docker/compose.yaml')).toContain('docker compose exec acme acme-stubs server owner create');
    expect(json(dir, 'engine/schemas/backend.schema.json')).toMatchObject({ description: 'A Acme Stubs definition.' });
    expect(read(dir, 'docker/compose.yaml')).toContain('name: acme-team');
    expect(read(dir, 'docker/compose.yaml')).toContain('      acme:');
    expect(read(dir, 'docker/Caddyfile')).toContain('reverse_proxy acme:8080');
    expect(read(dir, 'docker/smoke.sh')).toContain('docker exec -i acme acme-stubs server owner create');
    const checked = run(dir, '--check', '--brand', 'dummy.json');
    expect(checked.stderr).toBe('');
    expect(checked.status).toBe(0);
    const files = [...targets, ...generated];
    const before = files.map((file) => [read(dir, file), statSync(join(dir, file)).mtimeMs]);
    expect(run(dir, '--apply', '--brand', 'dummy.json').status).toBe(0);
    expect(files.map((file) => [read(dir, file), statSync(join(dir, file)).mtimeMs])).toEqual(before);
  });

  it.each(['missing', 'slug', 'legacy'] as const)('AC-3: rejects invalid %s values before writing', (kind) => {
    const dir = fixture();
    edit(dir, (brand) => {
      if (kind === 'missing') delete brand.product!.name;
      if (kind === 'slug') brand.packages!.engine = 'Not A Package';
      if (kind === 'legacy') brand.legacy!.homeDir = '.changed';
    });
    const result = run(dir, '--apply', '--brand', 'dummy.json');
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/product.name|packages.engine|legacy/);
    expect(existsSync(join(dir, generated[0]!))).toBe(false);
    if (kind === 'legacy') expect(run(dir, '--apply', '--brand', 'dummy.json', '--allow-legacy-change').status).toBe(0);
  });

  it('AC-3: pins the frozen logger name and rejects changes before writing', () => {
    expect(LEGACY.loggerName).toBe('local-backend');
    expect(json(root, 'brand.json').legacy).toMatchObject({ loggerName: 'local-backend' });
    const dir = fixture();
    edit(dir, (brand) => { brand.legacy!.loggerName = 'changed-logger'; });
    const result = run(dir, '--apply', '--brand', 'dummy.json');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('legacy is frozen');
    expect(existsSync(join(dir, generated[0]!))).toBe(false);
  });

  it('AC-4: flags new literals, stale allowlist entries, and output drift', () => {
    const dir = fixture();
    expect(run(dir, '--apply').status).toBe(0);
    writeFileSync(join(dir, 'engine/src/new.ts'), `export const title = ${JSON.stringify(BRAND.product.name)};`);
    expect(run(dir, '--check').stderr).toContain('engine/src/new.ts');
    writeFileSync(join(dir, 'brand.allowlist.json'), '["engine/src/new.ts"]');
    expect(run(dir, '--check').status).toBe(0);
    writeFileSync(join(dir, 'engine/src/new.ts'), 'export const title = "Other";');
    expect(run(dir, '--check').stderr).toContain('stale allowlist: engine/src/new.ts');
    writeFileSync(join(dir, generated[0]!), 'outdated');
    expect(run(dir, '--check').stderr).toContain(generated[0]);
  });

  it('AC-4: exempts apply-owned files from literals but still checks their drift', () => {
    const dir = fixture();
    expect(run(dir, '--apply').status).toBe(0);
    expect(run(dir, '--check').stderr).toBe('');
    expect(run(dir, '--check').status).toBe(0);
    for (const file of ['app/index.html', 'docker/smoke.sh']) {
      const original = read(dir, file);
      writeFileSync(join(dir, file), original.replace(BRAND.product.htmlTitle, 'Outdated title').replace(`docker exec -i ${BRAND.docker.service} `, 'docker exec -i outdated '));
      expect(run(dir, '--check').stderr).toContain(`out of date: ${file}`);
      expect(run(dir, '--apply').status).toBe(0);
      expect(read(dir, file)).toBe(original);
    }
  });

  it.each([
    ['engine/src/retired.ts', 'export const title = "Tempo Local Backend";'],
    ['engine/src/lowercase.ts', 'export const title = "tempo local backend";'],
    ['engine/src/sidecar.ts', 'export const binary = `tempo-engine-${triple}`;'],
    ['app/config.json', '{"crate":"local-backend-app"}'],
    ['app/other.toml', 'name = "local_backend_app_lib"'],
    ['engine/src/short.ts', 'export const title = "Tempo";'],
  ])('AC-6: rejects retired names in new source/config file %s', (file, content) => {
    const dir = fixture();
    expect(run(dir, '--apply').status).toBe(0);
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), content);
    const result = run(dir, '--check');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`retired display literal: ${file}`);
  });

  it('AC-6: keeps frozen identifiers, scoped packages and intentional test/docs mentions', () => {
    const dir = fixture();
    expect(run(dir, '--apply').status).toBe(0);
    writeFileSync(join(dir, 'engine/src/frozen.ts'), `"${LEGACY.envPrefix}DATA_DIR ${LEGACY.headerPrefix}token ${LEGACY.sessionCookie} ${LEGACY.serviceId} ${LEGACY.hkdfLabel} ${BRAND.packages.app} ${LEGACY.presetId}"`);
    writeFileSync(join(dir, 'engine/src/history.test.ts'), '"Tempo Local Backend tempo-engine"');
    writeFileSync(join(dir, 'engine/src/history.md'), 'Tempo Local Backend');
    expect(run(dir, '--check').stderr).toBe('');
    expect(run(dir, '--check').status).toBe(0);
  });

  it('AC-6: reads retired names from the brand and scans apply-owned files outside exact exemptions', () => {
    const dir = fixture();
    const brand = json(dir, 'brand.json');
    brand.retired = ['Former Display'];
    writeFileSync(join(dir, 'brand.json'), JSON.stringify(brand));
    expect(run(dir, '--apply').status).toBe(0);
    writeFileSync(join(dir, 'docker/Dockerfile'), `${read(dir, 'docker/Dockerfile')}\n# Former Display\n`);
    const result = run(dir, '--check');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('retired display literal: docker/Dockerfile');
  });

  it('AC-5: ignores frozen identifiers and documentation without ignoring new source files', () => {
    const dir = fixture();
    expect(run(dir, '--apply').status).toBe(0);
    writeFileSync(join(dir, 'engine/src/frozen.ts'), '"x-tempo-test TEMPO_DATA_DIR tempo_session tempo_app_csrf tempo-local-backend/{purpose}/v1 tempo-template @rn-tempo/local-backend/test"');
    writeFileSync(join(dir, 'engine/src/notes.md'), BRAND.product.name);
    expect(run(dir, '--check').stderr).toBe('');
    expect(run(dir, '--check').status).toBe(0);
  });
});

// Evaluate the generated object as JSON, without importing TS from outside the workspace.
function parseGeneratedLegacy(source: string): unknown {
  return JSON.parse(source.split('export const LEGACY = ')[1]!.split(' as const;')[0]!) as unknown;
}
