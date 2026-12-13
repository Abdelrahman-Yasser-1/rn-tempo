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

/**
 * The values in the Mac keychain: one generic password per environment, its data the environment's values as JSON in
 * base64. The account is this backend's own id (kept in `.data/secrets.json`, so a moved folder keeps its secrets) and
 * the environment's name in hex. A value never goes on a command line: `security -i` reads the command from its input,
 * with the data in hex (`-X`). That mode always exits 0, so every write is read back and compared.
 * Values kept in `.data/secrets.json` before the keychain was on are still read, and move to the keychain on the next save.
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

  private account(id: string, environment: string): string {
    return `${id}.${Buffer.from(environment, 'utf8').toString('hex')}`;
  }

  private withKeychain(args: string[]): string[] {
    return this.keychain === undefined ? args : [...args, this.keychain];
  }

  private read(account: string): Record<string, string> | undefined {
    const result = this.run(this.withKeychain(['find-generic-password', '-s', KEYCHAIN_SERVICE, '-a', account, '-w']));
    if (result.status === NOT_FOUND) return undefined;
    if (result.status !== 0) throw new KeychainError(`The keychain could not be read (security exited with ${String(result.status)}).`);
    let parsed: unknown;
    try {
      parsed = JSON.parse(Buffer.from(result.stdout.trim(), 'base64').toString('utf8'));
    } catch {
      throw new KeychainError('A keychain item of this backend could not be read as its values.');
    }
    if (!isValues(parsed)) throw new KeychainError('A keychain item of this backend could not be read as its values.');
    return parsed;
  }

  private remove(account: string): void {
    const result = this.run(this.withKeychain(['delete-generic-password', '-s', KEYCHAIN_SERVICE, '-a', account]));
    if (result.status !== 0 && result.status !== NOT_FOUND) throw new KeychainError(`The keychain item could not be removed (security exited with ${String(result.status)}).`);
  }

  get(environment: string): Record<string, string> | undefined {
    const id = this.id(false);
    const kept = id === undefined ? undefined : this.read(this.account(id, environment));
    return kept ?? this.file.get(environment);
  }

  set(environment: string, values: Record<string, string>): void {
    const id = this.id(true) ?? '';
    const account = this.account(id, environment);
    if (Object.keys(values).length === 0) {
      this.remove(account);
    } else {
      const text = JSON.stringify(values);
      const data = Buffer.from(Buffer.from(text, 'utf8').toString('base64'), 'ascii').toString('hex');
      const command = this.withKeychain(['add-generic-password', '-U', '-s', KEYCHAIN_SERVICE, '-a', account, '-X', data]).join(' ');
      this.run(['-i'], `${command}\n`);
      const back = this.read(account);
      if (back === undefined || JSON.stringify(back) !== text) throw new KeychainError(`The keychain did not keep the secrets of "${environment}". Nothing was changed.`);
    }
    this.file.delete(environment);
  }

  delete(environment: string): void {
    const id = this.id(false);
    if (id !== undefined) this.remove(this.account(id, environment));
    this.file.delete(environment);
  }
}

/** The store for this engine: the keychain when `secretsIn` says so, else `.data/secrets.json`. */
export function environmentSecrets(secrets: SecretStore, where: SecretsIn = secretsIn()): EnvironmentSecrets {
  return where === 'keychain' ? new KeychainEnvironmentSecrets(secrets) : new FileEnvironmentSecrets(secrets);
}
