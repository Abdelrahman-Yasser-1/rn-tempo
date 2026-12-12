import { DefinitionError } from '../schema.ts';

import { importBruno, isBruno } from './bruno.ts';
import { importCurl, isCurlText } from './curl-import.ts';
import { importHar, isHar } from './har.ts';
import { importInsomnia, insomniaVersion } from './insomnia.ts';
import { importMockoon, isMockoon } from './mockoon.ts';
import { importApi, MAX_IMPORT_BYTES, parseApiText, type ImportedApi, type ImportFormat } from './openapi.ts';
import { importPostman, postmanVersion } from './postman.ts';

type Json = Record<string, unknown>;

/** How each format is named to people (the dashboard, the CLI and warnings). */
export const FORMAT_LABELS: Readonly<Record<ImportFormat, string>> = {
  'openapi-3.0': 'OpenAPI 3.0',
  'openapi-3.1': 'OpenAPI 3.1',
  'swagger-2.0': 'Swagger 2.0',
  'postman-2.0': 'Postman collection v2.0',
  'postman-2.1': 'Postman collection v2.1',
  mockoon: 'Mockoon environment',
  'insomnia-4': 'Insomnia export v4',
  'insomnia-5': 'Insomnia collection v5',
  bruno: 'Bruno collection',
  har: 'HAR file',
  curl: 'cURL commands',
};

const SUPPORTED = 'an OpenAPI 3.x or Swagger 2.0 file, a Postman collection (v2.0 or v2.1), a Mockoon environment, an Insomnia export (v4 or v5), a Bruno collection exported as JSON, a HAR file or cURL commands';

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Imports a parsed document of any supported kind. `text` is the file text, for the hash. */
export function importDocument(doc: unknown, text: string): ImportedApi {
  if (isObject(doc) && (typeof doc.openapi === 'string' || typeof doc.swagger === 'string')) return importApi(doc, text);
  if (postmanVersion(doc) !== undefined) return importPostman(doc as Json, text);
  if (isMockoon(doc)) return importMockoon(doc, text);
  if (insomniaVersion(doc) !== undefined) return importInsomnia(doc as Json, text);
  if (isHar(doc)) return importHar(doc, text);
  if (isBruno(doc)) return importBruno(doc, text);
  if (isObject(doc) && isObject(doc.info) && Array.isArray(doc.requests)) throw new DefinitionError('This is a Postman collection v1, which is not supported. Export it from Postman as v2.1.');
  throw new DefinitionError(`This file is neither an API description nor a collection that can be imported. Use ${SUPPORTED}.`);
}

/**
 * Reads text of any supported kind and imports it. `file` is a name or URL: `.yaml`/`.yml` decides YAML; anything else is
 * tried as JSON first. Text that starts with `curl` is read as cURL commands.
 */
export function importAnyText(text: string, file: string): ImportedApi {
  if (text.length > MAX_IMPORT_BYTES) throw new DefinitionError('That file is larger than 10 MB.');
  if (/\.bru$/i.test(file)) throw new DefinitionError('A .bru file is one request of a Bruno collection. Export the whole collection as JSON from Bruno (the collection menu, Export) and import that file.');
  if (isCurlText(text)) return importCurl(text);
  return importDocument(parseApiText(text, file), text);
}
