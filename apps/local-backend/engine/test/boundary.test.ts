import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const script = resolve(import.meta.dirname, '../../scripts/check-boundary.mjs');
const temps: string[] = [];
const foreignPackage = '@rn-' + 'tempo/tsconfig';
const escaping = ['..', '..', '..', '..', 'outside.ts'].join('/');
function fixture(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'boundary-')));
  temps.push(dir);
  return dir;
}
function write(root: string, file: string, text: string): void {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}
function run(root: string) {
  return spawnSync(process.execPath, [script, '--root', root], { encoding: 'utf8' });
}
function exempt(root: string, file: string, match: string): void {
  write(
    root,
    'boundary.exemptions.json',
    JSON.stringify([{ file, match, reason: 'Phase L: temporary extraction fixture.' }]),
  );
}
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('T17.B3 extraction boundary', () => {
  it('AC-1: accepts local paths and the two own packages, including subpath imports', () => {
    const root = fixture();
    write(
      root,
      'engine/src/main.ts',
      "import './local.ts';\nimport '@rn-tempo/local-backend/test';",
    );
    write(root, 'app/tsconfig.json', '{"extends":"../tsconfig.base.json"}');
    write(root, 'app/package.json', '{"name":"@rn-tempo/local-backend-app"}');
    expect(run(root)).toMatchObject({ status: 0, stderr: '' });
  });

  it.each(['import', 'require', 'include', 'extends', 'path'])(
    'AC-2: rejects an escaping %s path with file, line and text',
    (kind) => {
      const root = fixture();
      const text = kind === 'import' ? `import '${escaping}';` : `${kind}('${escaping}')`;
      write(root, 'engine/src/main.ts', `// local code\n${text}`);
      const result = run(root);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(`engine/src/main.ts:2:`);
      expect(result.stderr).toContain(text);
    },
  );

  it.each(['extends', 'dependencies', 'devDependencies'])(
    'AC-3: rejects a monorepo package in %s',
    (key) => {
      const root = fixture();
      write(
        root,
        'app/config.json',
        JSON.stringify({
          [key]:
            key === 'extends' ? `${foreignPackage}/base.json` : { [foreignPackage]: 'workspace:*' },
        }),
      );
      expect(run(root)).toMatchObject({ status: 1 });
      expect(run(root).stderr).toContain('monorepo package');
    },
  );

  it('AC-4: rejects monorepo directory references, including comments', () => {
    const root = fixture();
    write(root, 'engine/src/main.ts', `// copied from ${'template'}/api/generated/openapi.json`);
    expect(run(root)).toMatchObject({ status: 1 });
    expect(run(root).stderr).toContain('monorepo directory');
  });

  it('AC-4: rejects absolute repository imports and external link dependencies', () => {
    const root = fixture();
    const outside = join(dirname(root), 'outside.ts');
    write(root, 'engine/src/main.ts', `import '${outside}';`);
    // A host repository root two levels above the boundary must be detected.
    const nested = join(root, 'apps', 'backend');
    write(
      nested,
      'engine/src/main.ts',
      `import '${outside}';\nimport '${join(root, 'outside.ts')}';`,
    );
    expect(run(nested).status).toBe(1);
    write(
      root,
      'engine/package.json',
      JSON.stringify({ dependencies: { external: `link:${escaping}` } }),
    );
    expect(run(root).stderr).toContain('external package link');
  });

  it('AC-5: accepts an exact file/match exemption and rejects it after the tie is removed', () => {
    const root = fixture();
    const text = `import '${escaping}';`;
    write(root, 'engine/src/main.ts', text);
    exempt(root, 'engine/src/main.ts', text);
    expect(run(root)).toMatchObject({ status: 0, stderr: '' });
    write(root, 'engine/src/main.ts', 'export {};');
    expect(run(root).status).toBe(1);
    expect(run(root).stderr).toContain('stale exemption');
  });

  it('AC-5: rejects an exemption for a missing file or an invalid reason', () => {
    const root = fixture();
    exempt(root, 'missing.ts', 'old reference');
    expect(run(root).stderr).toContain('stale exemption');
    write(root, 'boundary.exemptions.json', '[{"file":"a.ts","match":"x","reason":""}]');
    expect(run(root).status).toBe(1);
  });

  it('AC-6: skips build artifacts and binaries while scanning fixture source', () => {
    const root = fixture();
    for (const dir of [
      'node_modules',
      'target',
      'dist',
      'dist-web',
      'dist-sea',
      'dashboard',
      '.data',
      'coverage',
      'binaries',
      'gen',
    ]) {
      write(root, `${dir}/bad.ts`, `import '${escaping}';`);
    }
    write(root, 'asset.png', foreignPackage);
    expect(run(root).status).toBe(0);
    write(root, 'engine/test/fixtures/bad.ts', `import '${foreignPackage}';`);
    expect(run(root).status).toBe(1);
  });

  it('AC-6: rejects source symlinks that escape the boundary', () => {
    const root = fixture();
    const outside = fixture();
    write(outside, 'outside.ts', 'export {};');
    symlinkSync(join(outside, 'outside.ts'), join(root, 'linked.ts'));
    expect(run(root).stderr).toContain('symlink escapes boundary');
  });
});
