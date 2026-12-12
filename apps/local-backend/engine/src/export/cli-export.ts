import { join } from 'node:path';

import { readDefinitionText } from '../folder.ts';
import { buildOpenApi } from '../openapi.ts';
import { DefinitionError } from '../schema.ts';
import { buildPostmanCollection, checkBaseUrl } from './postman.ts';

/**
 * T17.H5: `export <dir> --to openapi|postman`. The text goes to the caller, which writes it to `--out` or stdout. The
 * backend archive is `snapshot export`, which streams a zip and so is a command of its own.
 */

export const EXPORT_FORMATS = ['openapi', 'postman'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface CliExportOptions {
  to: string | undefined;
  /** For Postman: the address put in `{{baseUrl}}`. Defaults to the address `serve` uses (`https://localhost:<port>` plus the base path). */
  baseUrl?: string | undefined;
}

export function exportFromCli(dir: string, options: CliExportOptions): string {
  const to = options.to;
  if (to === undefined || !(EXPORT_FORMATS as readonly string[]).includes(to)) {
    throw new DefinitionError(`export needs --to ${EXPORT_FORMATS.join(' or ')}. For an archive of the whole backend use \`snapshot export <dir> <file.zip>\`.`);
  }
  const { definition } = readDefinitionText(join(dir, 'backend.json'));
  if (to === 'openapi') return `${JSON.stringify(buildOpenApi(definition), null, 2)}\n`;
  let baseUrl = `${definition.https ? 'https' : 'http'}://localhost:${String(definition.port)}${definition.basePath ?? ''}`;
  if (options.baseUrl !== undefined) {
    const checked = checkBaseUrl(options.baseUrl);
    if (checked === undefined) throw new DefinitionError('--base-url must be an http: or https: address without a user name, query or fragment.');
    baseUrl = checked;
  }
  return `${JSON.stringify(buildPostmanCollection(definition, { baseUrl }), null, 2)}\n`;
}
