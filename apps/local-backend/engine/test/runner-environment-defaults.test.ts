import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { RunnerFiles } from '../src/runner/files.ts';
import { prepareSend } from '../src/runner/send.ts';
import { SecretStore } from '../src/secrets.ts';

function project() {
  const dir = mkdtempSync(join(tmpdir(), 'runner-env-defaults-'));
  const dataDir = join(dir, '.data');
  mkdirSync(dataDir);
  const files = new RunnerFiles({ dir, dataDir, secrets: new SecretStore(dataDir), baseUrl: () => 'http://127.0.0.1:3000' });
  files.writeEnvironment('Staging', { variables: [{ name: 'baseUrl', value: 'https://staging.example' }, { name: 'token', secret: true, value: 's3cret' }] });
  return { dir, files };
}

const send = (files: RunnerFiles, request: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  prepareSend(
    { environment: 'Staging', request: { method: 'GET', url: '{{baseUrl}}/me', headers: [], ...request }, ...extra },
    (name) => files.values(name),
    (path) => files.inherited(path, 'request'),
    (name) => files.environmentDefaults(name),
  );

describe('headers and auth an environment gives its requests', () => {
  it('keeps them in the environment file, next to its variables, and keeps them when the variables change', () => {
    const { dir, files } = project();
    const saved = files.setEnvironmentDefaults('Staging', { headers: [{ name: 'X-Tenant', value: 'acme' }], auth: { kind: 'bearer', token: '{{token}}' } });
    expect(saved.headers).toEqual([{ name: 'X-Tenant', value: 'acme' }]);
    expect(saved.auth).toEqual({ kind: 'bearer', token: '{{token}}' });
    const file = () => JSON.parse(readFileSync(join(dir, 'environments', 'Staging.json'), 'utf8')) as Record<string, unknown>;
    expect(file().auth).toEqual({ kind: 'bearer', token: '{{token}}' });
    expect(JSON.stringify(file())).not.toContain('s3cret');
    files.writeEnvironment('Staging', { variables: [{ name: 'baseUrl', value: 'https://two.example' }, { name: 'token', secret: true }] });
    expect(file().headers).toEqual([{ name: 'X-Tenant', value: 'acme' }]);
    files.setEnvironmentDefaults('Staging', {});
    expect(file()).toEqual({ variables: [{ name: 'baseUrl', value: 'https://two.example' }, { name: 'token', secret: true }] });
  });

  it('adds them to a send after the request\'s own, with variables filled in', () => {
    const { files } = project();
    files.setEnvironmentDefaults('Staging', { headers: [{ name: 'X-Tenant', value: 'acme' }, { name: 'Accept', value: 'text/plain' }], auth: { kind: 'bearer', token: '{{token}}' } });
    const plain = send(files, {});
    expect(plain.request.headers).toEqual([
      { name: 'X-Tenant', value: 'acme' },
      { name: 'Accept', value: 'text/plain' },
      { name: 'Authorization', value: 'Bearer s3cret' },
    ]);
    expect(plain.written.headers).toEqual([]);
    const own = send(files, { headers: [{ name: 'accept', value: 'application/json' }, { name: 'Authorization', value: 'Basic x' }] });
    expect(own.request.headers).toEqual([
      { name: 'accept', value: 'application/json' },
      { name: 'Authorization', value: 'Basic x' },
      { name: 'X-Tenant', value: 'acme' },
    ]);
    const other = prepareSend({ environment: 'Local', request: { method: 'GET', url: '{{baseUrl}}/me', headers: [] } }, (name) => files.values(name), undefined, (name) => files.environmentDefaults(name));
    expect(other.request.headers).toEqual([]);
  });

  it('puts a folder\'s before the environment\'s', () => {
    const { dir, files } = project();
    files.setEnvironmentDefaults('Staging', { headers: [{ name: 'X-Tenant', value: 'acme' }], auth: { kind: 'apikey', name: 'X-Key', place: 'header', value: 'k' } });
    mkdirSync(join(dir, 'requests', 'Shop'), { recursive: true });
    writeFileSync(join(dir, 'requests', 'Shop', '.folder.json'), JSON.stringify({ headers: [{ name: 'X-Tenant', value: 'shop' }], auth: { kind: 'bearer', token: 'folder' } }));
    writeFileSync(join(dir, 'requests', 'Shop', 'Me.json'), JSON.stringify({ method: 'GET', url: '{{baseUrl}}/me', headers: [] }));
    const sent = send(files, {}, { path: 'Shop/Me' });
    expect(sent.request.headers).toEqual([
      { name: 'X-Tenant', value: 'shop' },
      { name: 'Authorization', value: 'Bearer folder' },
      { name: 'X-Key', value: 'k' },
    ]);
  });

  it('refuses Local, bad headers and bad auth', () => {
    const { files } = project();
    expect(() => files.setEnvironmentDefaults('Local', {})).toThrow(/built in/);
    expect(() => files.setEnvironmentDefaults('Gone', {})).toThrow(/No environment/);
    expect(() => files.setEnvironmentDefaults('Staging', { headers: [{ name: 'a b', value: '' }] })).toThrow(/Invalid headers/);
    expect(() => files.setEnvironmentDefaults('Staging', { headers: [{ name: 'X', value: '1' }, { name: 'x', value: '2' }] })).toThrow(/listed twice/);
    expect(() => files.setEnvironmentDefaults('Staging', { auth: { kind: 'oauth' } })).toThrow(/Invalid auth/);
    expect(() => files.setEnvironmentDefaults('Staging', { variables: [] })).toThrow(/Send/);
    expect(files.environmentDefaults('Local')).toEqual({});
    expect(files.environmentDefaults('../x')).toEqual({});
  });
});
