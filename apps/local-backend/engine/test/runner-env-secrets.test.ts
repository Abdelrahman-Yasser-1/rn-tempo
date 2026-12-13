import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { RunnerFiles } from '../src/runner/files.ts';
import { FileEnvironmentSecrets, KEYCHAIN_SERVICE, KeychainEnvironmentSecrets, KeychainError, secretsIn, type SecurityRunner } from '../src/runner/environment-secrets.ts';
import { SecretStore } from '../src/secrets.ts';

const temp = (): string => mkdtempSync(join(tmpdir(), 'env-secrets-'));

/** A stand-in for `/usr/bin/security`: generic passwords by service and account, with every call recorded. */
function fakeSecurity(options: { keep?: boolean; failReads?: boolean } = {}): { run: SecurityRunner; items: Map<string, string>; argv: string[][] } {
  const items = new Map<string, string>();
  const argv: string[][] = [];
  const flag = (args: string[], name: string): string => args[args.indexOf(name) + 1] ?? '';
  const run: SecurityRunner = (args, input) => {
    argv.push(args);
    if (args[0] === '-i') {
      for (const text of (input ?? '').trim().split('\n')) {
        const line = text.split(' ');
        const key = `${flag(line, '-s')}|${flag(line, '-a')}`;
        if (line[0] === 'add-generic-password' && options.keep !== false) items.set(key, flag(line, '-w'));
        if (line[0] === 'delete-generic-password') items.delete(key);
      }
      return { status: 0, stdout: 'security> ' };
    }
    const key = `${flag(args, '-s')}|${flag(args, '-a')}`;
    if (args[0] === 'find-generic-password') {
      if (options.failReads === true) return { status: 51, stdout: '' };
      const data = items.get(key);
      return data === undefined ? { status: 44, stdout: '' } : { status: 0, stdout: `${data}\n` };
    }
    if (args[0] === 'delete-generic-password') return items.delete(key) ? { status: 0, stdout: '' } : { status: 44, stdout: '' };
    return { status: 1, stdout: '' };
  };
  return { run, items, argv };
}

describe('environment secrets', () => {
  it('uses the keychain only on a Mac and only when asked', () => {
    expect(secretsIn({ TEMPO_SECRETS: 'keychain' }, 'darwin')).toBe('keychain');
    expect(secretsIn({}, 'darwin')).toBe('file');
    expect(secretsIn({ TEMPO_SECRETS: 'keychain' }, 'linux')).toBe('file');
    expect(secretsIn({ TEMPO_SECRETS: 'file' }, 'darwin')).toBe('file');
  });

  it('keeps values in .data/secrets.json when the keychain is off', () => {
    const dir = temp();
    const store = new FileEnvironmentSecrets(new SecretStore(dir));
    expect(store.get('Staging')).toBeUndefined();
    store.set('Staging', { token: 'tk-1' });
    expect(store.get('Staging')).toEqual({ token: 'tk-1' });
    expect(JSON.parse(readFileSync(join(dir, 'secrets.json'), 'utf8'))).toEqual({ runner: { environments: { Staging: { token: 'tk-1' } } } });
    store.delete('Staging');
    expect(store.get('Staging')).toBeUndefined();
  });

  it('keeps values in the keychain, never on a command line, and reads them back', () => {
    const dir = temp();
    const fake = fakeSecurity();
    const store = new KeychainEnvironmentSecrets(new SecretStore(dir), { run: fake.run });
    expect(store.get('My Staging')).toBeUndefined();
    store.set('My Staging', { token: 'tk-secret-1', note: 'café ✓' });
    expect(store.get('My Staging')).toEqual({ token: 'tk-secret-1', note: 'café ✓' });
    expect(fake.items.size).toBe(1);
    const [key] = [...fake.items.keys()];
    expect(key?.startsWith(`${KEYCHAIN_SERVICE}|`)).toBe(true);
    // The account is the backend's id and the name in hex; no value is in any argument.
    expect(key).toMatch(/\|[0-9a-f]{24}\.[0-9a-f]+\.0$/);
    expect(JSON.stringify(fake.argv)).not.toContain('tk-secret-1');
    expect(readFileSync(join(dir, 'secrets.json'), 'utf8')).not.toContain('tk-secret-1');
    store.set('My Staging', {});
    expect(fake.items.size).toBe(0);
  });

  it('splits a long value over several items and removes the ones no longer needed', () => {
    const fake = fakeSecurity();
    const store = new KeychainEnvironmentSecrets(new SecretStore(temp()), { run: fake.run });
    store.set('Staging', { certificate: 'c'.repeat(5000) });
    expect(fake.items.size).toBe(4);
    expect([...fake.items.values()].every((part) => part.length <= 2000)).toBe(true);
    expect(store.get('Staging')).toEqual({ certificate: 'c'.repeat(5000) });
    store.set('Staging', { token: 'short' });
    expect(fake.items.size).toBe(1);
    expect(store.get('Staging')).toEqual({ token: 'short' });
    expect(() => store.set('Staging', { big: 'b'.repeat(200 * 1024) })).toThrow(/more than the keychain keeps/);
    expect(store.get('Staging')).toEqual({ token: 'short' });
  });

  it('reads values kept in the file before, and moves them on the next save', () => {
    const dir = temp();
    const secrets = new SecretStore(dir);
    new FileEnvironmentSecrets(secrets).set('Staging', { token: 'old' });
    const fake = fakeSecurity();
    const store = new KeychainEnvironmentSecrets(secrets, { run: fake.run });
    expect(store.get('Staging')).toEqual({ token: 'old' });
    store.set('Staging', { token: 'new' });
    expect(store.get('Staging')).toEqual({ token: 'new' });
    expect(new FileEnvironmentSecrets(secrets).get('Staging')).toBeUndefined();
    store.delete('Staging');
    expect(store.get('Staging')).toBeUndefined();
  });

  it('says so when the keychain does not keep a value, and leaves the file as it was', () => {
    const dir = temp();
    const secrets = new SecretStore(dir);
    new FileEnvironmentSecrets(secrets).set('Staging', { token: 'old' });
    const store = new KeychainEnvironmentSecrets(secrets, { run: fakeSecurity({ keep: false }).run });
    expect(() => store.set('Staging', { token: 'new' })).toThrow(KeychainError);
    expect(new FileEnvironmentSecrets(secrets).get('Staging')).toEqual({ token: 'old' });
    const broken = new KeychainEnvironmentSecrets(secrets, { run: fakeSecurity({ failReads: true }).run });
    expect(() => broken.get('Staging')).toThrow(/could not be read/);
  });

  it('sends with keychain values, lists where they are kept, and deletes them with the environment', () => {
    const dir = temp();
    mkdirSync(join(dir, '.data'));
    const secrets = new SecretStore(join(dir, '.data'));
    const fake = fakeSecurity();
    const files = new RunnerFiles({ dir, dataDir: join(dir, '.data'), secrets, environmentSecrets: new KeychainEnvironmentSecrets(secrets, { run: fake.run }), baseUrl: () => '' });
    files.writeEnvironment('Staging', { variables: [{ name: 'host', value: 'x.test' }, { name: 'token', value: 'tk-9', secret: true }] });
    expect(files.values('Staging')).toEqual({ host: 'x.test', token: 'tk-9' });
    const listed = files.environments();
    expect(listed.secretsIn).toBe('keychain');
    expect(listed.environments.find((environment) => environment.name === 'Staging')?.variables).toEqual([{ name: 'host', value: 'x.test' }, { name: 'token', secret: true, hasValue: true }]);
    // Saved again without the value: it is kept.
    files.writeEnvironment('Staging', { variables: [{ name: 'token', secret: true }] });
    expect(files.values('Staging')).toEqual({ token: 'tk-9' });
    files.deleteEnvironment('Staging');
    expect(fake.items.size).toBe(0);
    expect(new RunnerFiles({ dir, dataDir: join(dir, '.data'), secrets, baseUrl: () => '' }).environments().secretsIn).toBe('file');
  });
});

/** The real `security` on a Mac, with a keychain of its own that is deleted after. */
describe.runIf(process.platform === 'darwin')('environment secrets in a real keychain', () => {
  let dir = '';
  let keychain = '';
  beforeAll(() => {
    dir = temp();
    keychain = join(dir, 'test.keychain-db');
    expect(spawnSync('/usr/bin/security', ['create-keychain', '-p', 'test', keychain]).status).toBe(0);
    expect(spawnSync('/usr/bin/security', ['unlock-keychain', '-p', 'test', keychain]).status).toBe(0);
  });
  afterAll(() => {
    spawnSync('/usr/bin/security', ['delete-keychain', keychain]);
    rmSync(dir, { recursive: true, force: true });
  });

  it('saves, reads, replaces and deletes an environment’s values', () => {
    const data = join(dir, 'data');
    mkdirSync(data);
    writeFileSync(join(data, 'secrets.json'), '{}\n', { mode: 0o600 });
    // What `security -i` answers is printed, so a failure on CI says why (only test values pass through here).
    const run: SecurityRunner = (args, input) => {
      const result = spawnSync('/usr/bin/security', args, { input, encoding: 'utf8', timeout: 15_000 });
      if (args[0] === '-i') console.log(`security -i exited ${String(result.status)}: ${result.stdout.slice(0, 2000)} ${result.stderr.slice(0, 2000)}`);
      return { status: result.status, stdout: result.stdout };
    };
    const store = new KeychainEnvironmentSecrets(new SecretStore(data), { keychain, run });
    store.set('Short', { token: 'tk-0' });
    expect(store.get('Short')).toEqual({ token: 'tk-0' });
    store.set('Staging env', { token: 'tk-1', note: 'café ✓', long: 'x'.repeat(5000) });
    expect(store.get('Staging env')).toEqual({ token: 'tk-1', note: 'café ✓', long: 'x'.repeat(5000) });
    store.set('Staging env', { token: 'tk-2' });
    expect(store.get('Staging env')).toEqual({ token: 'tk-2' });
    store.delete('Staging env');
    expect(store.get('Staging env')).toBeUndefined();
  });
});
