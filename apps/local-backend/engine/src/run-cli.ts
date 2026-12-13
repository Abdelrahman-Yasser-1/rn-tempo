import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

import { DATA_DIR, DEFINITION_FILE, readDefinitionText } from './folder.ts';
import { parseRun, runCollection } from './runner/collection.ts';
import { LOCAL_ENVIRONMENT, RunnerFiles } from './runner/files.ts';
import { sendOverNetwork } from './runner/send.ts';
import { DefinitionError } from './schema.ts';
import { SecretStore } from './secrets.ts';
import type { RunnerRunReport } from './shared/admin-api.ts';

export interface RunCliOptions {
  /** The environment; `Local` (this backend's `baseUrl`) when none is named. */
  environment?: string | undefined;
  /** `name=value` pairs from `--var`; they win over the environment's values. */
  vars?: string[] | undefined;
  /** The `Local` environment's `baseUrl`. By default the address `serve` uses for this folder. */
  baseUrl?: string | undefined;
}

/** `name=value` pairs into variables, or a reason. */
export function parseVars(pairs: string[]): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const pair of pairs) {
    const at = pair.indexOf('=');
    if (at <= 0) throw new DefinitionError(`--var needs name=value, not "${pair}".`);
    variables[pair.slice(0, at)] = pair.slice(at + 1);
  }
  return variables;
}

/** Where `serve` answers for this folder by default: its port, on https when it asks for https and has a certificate. */
export function servedBaseUrl(dir: string): string {
  const { definition } = readDefinitionText(join(dir, DEFINITION_FILE));
  const certs = definition.certsDir === undefined ? join(dir, DATA_DIR, 'certs') : isAbsolute(definition.certsDir) ? definition.certsDir : resolve(dir, definition.certsDir);
  const https = definition.https && existsSync(join(certs, 'cert.pem')) && existsSync(join(certs, 'key.pem'));
  return `${https ? 'https' : 'http'}://127.0.0.1:${String(definition.port)}`;
}

/**
 * `run <dir> <collection>` (T17.E6): runs a collection's saved requests from this machine, as a local engine sends them
 * (any URL). It reads the folder and changes nothing in it, not even the runner's history.
 */
export async function runFromCli(dir: string, collection: string, options: RunCliOptions = {}): Promise<RunnerRunReport> {
  const baseUrl = options.baseUrl ?? servedBaseUrl(dir);
  const files = new RunnerFiles({ dir, dataDir: join(dir, DATA_DIR), secrets: new SecretStore(join(dir, DATA_DIR)), baseUrl: () => baseUrl });
  const variables = parseVars(options.vars ?? []);
  const run = parseRun({ collection, environment: options.environment ?? LOCAL_ENVIRONMENT, ...(Object.keys(variables).length === 0 ? {} : { variables }) });
  return runCollection(files, run, (request, settings) => sendOverNetwork(request, settings, { allowPrivate: true, requireHttps: false }, undefined, files.bodyFiles));
}
