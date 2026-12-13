import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

import { BRAND } from '../brand.ts';
import type { SecretStore } from '../secrets.ts';

/** Where an environment's secret values are kept: the Mac keychain, or the backend's `.data/secrets.json`. */
export type SecretsIn = 'keychain' | 'file';

/** The environment variable that turns the keychain on. The desktop app sets it when it starts an engine on a Mac. */
export const SECRETS_IN_ENV = 'TEMPO_SECRETS';

/** `keychain` only on a Mac and only when asked (`TEMPO_SECRETS=keychain`), so tests and servers never touch a keychain. */
export function secretsIn(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): SecretsIn {
  return env[SECRETS_IN_ENV] === 'keychain' && platform === 'darwin' ? 'keychain' : 'file';
}

/** The secret values of each environment, by environment name and then variable name. */
export interface EnvironmentSecrets {
  readonly where: SecretsIn;
  /** The values kept for an environment, or undefined when none are. */
  get(environment: string): Record<string, string> | undefined;
  /** Replaces the values kept for an environment. An empty object removes them. */
  set(environment: string, values: Record<string, string>): void;
  delete(environment: string): void;
}

/** The keychain could not be read or written. The message says which, and never holds a value. */
export class KeychainError extends Error {}

const SECTION = 'runner';

const isValues = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && Object.values(value).every((item) => typeof item === 'string');

/** The values in `.data/secrets.json`, under `runner.environments` (the way they were always kept). */
export class FileEnvironmentSecrets implements EnvironmentSecrets {
  readonly where = 'file';
  private readonly secrets: SecretStore;

  constructor(secrets: SecretStore) {
    this.secrets = secrets;
  }

  get(environment: string): Record<string, string> | undefined {
    const all = this.secrets.section(SECTION).environments;
    if (typeof all !== 'object' || all === null) return undefined;
    const values = (all as Record<string, unknown>)[environment];
    return isValues(values) ? values : undefined;
  }

  set(environment: string, values: Record<string, string>): void {
    this.secrets.setSection(SECTION, (section) => {
      const all = (typeof section.environments === 'object' && section.environments !== null ? section.environments : {}) as Record<string, unknown>;
      if (Object.keys(values).length > 0) all[environment] = values;
      else delete all[environment];
      if (Object.keys(all).length > 0) section.environments = all;
      else delete section.environments;
    });
  }

  delete(environment: string): void {
    if (this.get(environment) !== undefined) this.set(environment, {});
  }
}

/** Runs `/usr/bin/security` with these arguments and, when given, this text on its standard input. */
export type SecurityRunner = (args: string[], input?: string) => { status: number | null; stdout: string };

const runSecurity: SecurityRunner = (args, input) => {
  const result = spawnSync('/usr/bin/security', args, { input, encoding: 'utf8', timeout: 15_000, maxBuffer: 16 * 1024 * 1024 });
  if (result.error !== undefined) throw new KeychainError(`The keychain could not be reached: ${result.error.message}`);
  return { status: result.status, stdout: result.stdout };
};

/** `security` exits with this when there is no such item (errSecItemNotFound). */
const NOT_FOUND = 44;

/** The item's service, the name the item has in Keychain Access. */
export const KEYCHAIN_SERVICE = `${BRAND.packages.cliBin}.request-runner`;

/** Base64 characters in one keychain item. `security -i` reads a line of at most a few thousand characters. */
const CHUNK = 2000;
/** The most an environment's values take in the keychain (base64), so a read stays a handful of calls. */
const MAX_KEYCHAIN = 256 * 1024;

/**
 * The values in the Mac keychain: an environment's values as JSON in base64, split over generic passwords of at most
 * 2,000 characters each (`security -i` reads short lines). Each item's account is this backend's own id (kept in
 * `.data/secrets.json`, so a moved folder keeps its secrets), the environment's name in hex and the part's number.
 * A value never goes on a command line: `security -i` reads the commands from its input. That mode always exits 0,
 * so every write is read back and compared. Values kept in `.data/secrets.json` before the keychain was on are still
 * read, and move to the keychain on the next save.
 */
export class KeychainEnvironmentSecrets implements EnvironmentSecrets {
  readonly where = 'keychain';
  private readonly file: FileEnvironmentSecrets;
  private readonly secrets: SecretStore;
  private readonly run: SecurityRunner;
  private readonly keychain: string | undefined;

  /** `keychain` is a keychain file to use instead of the default one (the tests use their own). */
  constructor(secrets: SecretStore, options: { run?: SecurityRunner; keychain?: string } = {}) {
    this.secrets = secrets;
    this.file = new FileEnvironmentSecrets(secrets);
    this.run = options.run ?? runSecurity;
    if (options.keychain !== undefined && !/^[\w./-]+$/.test(options.keychain)) throw new KeychainError('A keychain path is letters, digits and _ . / - only.');
    this.keychain = options.keychain;
  }

  private id(create: boolean): string | undefined {
    const current = this.secrets.section(SECTION).keychainId;
    if (typeof current === 'string' && /^[0-9a-f]{16,64}$/.test(current)) return current;
    if (!create) return undefined;
    const id = randomBytes(12).toString('hex');
    this.secrets.setSection(SECTION, (section) => {
      section.keychainId = id;
    });
    return id;
  }

  private account(id: string, environment: string, part: number): string {
    return `${id}.${Buffer.from(environment, 'utf8').toString('hex')}.${String(part)}`;
  }

  private withKeychain(args: string[]): string[] {
    return this.keychain === undefined ? args : [...args, this.keychain];
  }

  /** The parts of an environment's item, in order, as written. Empty when there are none. */
  private parts(id: string, environment: string): string[] {
    const parts: string[] = [];
    for (let part = 0; part * CHUNK <= MAX_KEYCHAIN; part += 1) {
      const result = this.run(this.withKeychain(['find-generic-password', '-s', KEYCHAIN_SERVICE, '-a', this.account(id, environment, part), '-w']));
      if (result.status === NOT_FOUND) break;
      if (result.status !== 0) throw new KeychainError(`The keychain could not be read (security exited with ${String(result.status)}).`);
      parts.push(result.stdout.trim());
    }
    return parts;
  }

  private read(id: string, environment: string): Record<string, string> | undefined {
    const parts = this.parts(id, environment);
    if (parts.length === 0) return undefined;
    let parsed: unknown;
    try {
      parsed = JSON.parse(Buffer.from(parts.join(''), 'base64').toString('utf8'));
    } catch {
      throw new KeychainError('A keychain item of this backend could not be read as its values.');
    }
    if (!isValues(parsed)) throw new KeychainError('A keychain item of this backend could not be read as its values.');
    return parsed;
  }

  /** Writes the parts (base64, never on a command line) and removes the ones after them. */
  private write(id: string, environment: string, data: string): void {
    const before = this.parts(id, environment).length;
    const lines: string[] = [];
    const count = Math.ceil(data.length / CHUNK);
    for (let part = 0; part < count; part += 1) {
      lines.push(this.withKeychain(['add-generic-password', '-U', '-s', KEYCHAIN_SERVICE, '-a', this.account(id, environment, part), '-w', data.slice(part * CHUNK, (part + 1) * CHUNK)]).join(' '));
    }
    for (let part = count; part < before; part += 1) {
      lines.push(this.withKeychain(['delete-generic-password', '-s', KEYCHAIN_SERVICE, '-a', this.account(id, environment, part)]).join(' '));
    }
    if (lines.length > 0) this.run(['-i'], `${lines.join('\n')}\n`);
  }

  get(environment: string): Record<string, string> | undefined {
    const id = this.id(false);
    const kept = id === undefined ? undefined : this.read(id, environment);
    return kept ?? this.file.get(environment);
  }

  set(environment: string, values: Record<string, string>): void {
    const id = this.id(true) ?? '';
    const text = Object.keys(values).length === 0 ? '' : JSON.stringify(values);
    const data = Buffer.from(text, 'utf8').toString('base64');
    if (data.length > MAX_KEYCHAIN) throw new KeychainError(`The secrets of "${environment}" are more than the keychain keeps for one environment (192 KB). Nothing was changed.`);
    this.write(id, environment, data);
    const back = this.read(id, environment);
    if (text === '' ? back !== undefined : back === undefined || JSON.stringify(back) !== text) {
      throw new KeychainError(`The keychain did not keep the secrets of "${environment}". Nothing was changed.`);
    }
    this.file.delete(environment);
  }

  delete(environment: string): void {
    const id = this.id(false);
    if (id !== undefined) this.write(id, environment, '');
    this.file.delete(environment);
  }
}

/** The store for this engine: the keychain when `secretsIn` says so, else `.data/secrets.json`. */
export function environmentSecrets(secrets: SecretStore, where: SecretsIn = secretsIn()): EnvironmentSecrets {
  return where === 'keychain' ? new KeychainEnvironmentSecrets(secrets) : new FileEnvironmentSecrets(secrets);
}
