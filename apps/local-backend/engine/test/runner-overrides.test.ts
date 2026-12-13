import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { OVERRIDES_FILE, RunnerFiles } from '../src/runner/files.ts';
import { SecretStore } from '../src/secrets.ts';

function project() {
  const dir = mkdtempSync(join(tmpdir(), 'runner-overrides-'));
  const dataDir = join(dir, '.data');
  mkdirSync(dataDir);
  const files = new RunnerFiles({ dir, dataDir, secrets: new SecretStore(dataDir), baseUrl: () => 'http://127.0.0.1:3000' });
  return { dir, dataDir, files };
}

describe('values set on this machine only', () => {
  it('sends with them over the environment\'s own, and keeps them out of the project', () => {
    const { dir, dataDir, files } = project();
    files.writeEnvironment('Staging', { variables: [{ name: 'baseUrl', value: 'https://staging.example' }, { name: 'user', value: 'ana' }] });
    const answered = files.setOverrides('Staging', { overrides: { baseUrl: 'http://192.168.1.4:3000' } });
    expect(answered.variables[0]).toEqual({ name: 'baseUrl', value: 'https://staging.example', override: 'http://192.168.1.4:3000' });
    expect(files.values('Staging')).toEqual({ baseUrl: 'http://192.168.1.4:3000', user: 'ana' });
    expect(files.environments().environments.find((e) => e.name === 'Staging')?.variables[0]?.override).toBe('http://192.168.1.4:3000');
    expect(readFileSync(join(dir, 'environments', 'Staging.json'), 'utf8')).not.toContain('192.168');
    expect(JSON.parse(readFileSync(join(dataDir, OVERRIDES_FILE), 'utf8'))).toEqual({ Staging: { baseUrl: 'http://192.168.1.4:3000' } });

    files.setOverrides('Staging', { overrides: { baseUrl: '' } });
    expect(files.values('Staging')).toEqual({ baseUrl: 'https://staging.example', user: 'ana' });
    expect(existsSync(join(dataDir, OVERRIDES_FILE))).toBe(false);
  });

  it('lets Local point at another address', () => {
    const { files } = project();
    files.setOverrides('Local', { overrides: { baseUrl: 'http://127.0.0.1:4000' } });
    expect(files.values('Local')).toEqual({ baseUrl: 'http://127.0.0.1:4000' });
    expect(files.environments().environments[0]?.variables[0]).toEqual({ name: 'baseUrl', value: 'http://127.0.0.1:3000', override: 'http://127.0.0.1:4000' });
  });

  it('refuses secrets, unknown names and environments that are not there', () => {
    const { files } = project();
    files.writeEnvironment('Staging', { variables: [{ name: 'baseUrl', value: 'https://staging.example' }, { name: 'apiKey', secret: true, value: 'k' }] });
    expect(() => files.setOverrides('Staging', { overrides: { apiKey: 'x' } })).toThrow(/secret/);
    expect(() => files.setOverrides('Staging', { overrides: { nope: 'x' } })).toThrow(/no variable "nope"/);
    expect(() => files.setOverrides('Staging', { overrides: { baseUrl: 1 } })).toThrow(/64 KB/);
    expect(() => files.setOverrides('Staging', {})).toThrow(/overrides/);
    expect(() => files.setOverrides('Gone', { overrides: {} })).toThrow(/No environment/);
  });

  it('forgets them with the environment', () => {
    const { dataDir, files } = project();
    files.writeEnvironment('Staging', { variables: [{ name: 'baseUrl', value: 'https://staging.example' }] });
    files.writeEnvironment('Prod', { variables: [{ name: 'baseUrl', value: 'https://prod.example' }] });
    files.setOverrides('Staging', { overrides: { baseUrl: 'http://a' } });
    files.setOverrides('Prod', { overrides: { baseUrl: 'http://b' } });
    files.deleteEnvironment('Staging');
    expect(JSON.parse(readFileSync(join(dataDir, OVERRIDES_FILE), 'utf8'))).toEqual({ Prod: { baseUrl: 'http://b' } });
  });
});
