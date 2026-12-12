import { DefinitionError } from '../schema.ts';

import { collect, hasBearer, headerPairs, isRecord, queryNames, type DraftRequest } from './collect.ts';
import type { ImportedApi } from './openapi.ts';

type Json = Record<string, unknown>;

/** A HAR file (what a browser's network panel saves): `log.entries`. */
export const isHar = (doc: unknown): doc is Json => isRecord(doc) && isRecord(doc.log) && Array.isArray(doc.log.entries);

const isJsonType = (type: string): boolean => /^application\/(.+\+)?json|^text\/json/i.test(type.trim());

/** The response text of an entry, decoded when the HAR stored it as base64. */
function contentText(content: Json): string | undefined {
  if (typeof content.text !== 'string') return undefined;
  if (content.encoding === 'base64') {
    try {
      return Buffer.from(content.text, 'base64').toString('utf8');
    } catch {
      return undefined;
    }
  }
  return content.text;
}

/**
 * Reads recorded traffic: each JSON request becomes an endpoint, and each status it answered a scenario. Requests for
 * pages, scripts, styles and images are left out, and so are request headers and cookies, which can hold sign-in data.
 * Number and id segments (`/users/42`) become parameters, so the same route recorded twice becomes one endpoint.
 */
export function importHar(doc: Json, fileText: string): ImportedApi {
  const log = doc.log as Json;
  const entries = (log.entries as unknown[]).filter(isRecord);
  if (entries.length === 0) throw new DefinitionError('This HAR file has no requests.');
  const warnings: string[] = [];
  const drafts: DraftRequest[] = [];
  const hosts = new Set<string>();
  let notApi = 0;
  for (const entry of entries) {
    const request = isRecord(entry.request) ? entry.request : undefined;
    const response = isRecord(entry.response) ? entry.response : undefined;
    if (request === undefined || typeof request.url !== 'string') continue;
    const content = response !== undefined && isRecord(response.content) ? response.content : {};
    const mimeType = typeof content.mimeType === 'string' ? content.mimeType : '';
    const body = contentText(content);
    const status = response === undefined ? 0 : Number(response.status);
    // A JSON answer, or an empty one (204, a DELETE) to an API-looking request, counts; anything else is a page or an asset.
    const empty = body === undefined || body === '' || status === 204;
    const sentJson = isJsonType(String(isRecord(request.postData) ? request.postData.mimeType ?? '' : ''));
    if (!isJsonType(mimeType) && !(empty && (sentJson || ['POST', 'PUT', 'PATCH', 'DELETE'].includes(String(request.method).toUpperCase())))) {
      notApi += 1;
      continue;
    }
    if (status === 0) {
      notApi += 1;
      continue;
    }
    try {
      hosts.add(new URL(request.url).host);
    } catch {
      // routeOf still reads the path
    }
    const query = Array.isArray(request.queryString) ? request.queryString.filter((pair): pair is Json => isRecord(pair) && typeof pair.name === 'string').map((pair) => String(pair.name)) : queryNames(request.url);
    drafts.push({
      method: typeof request.method === 'string' ? request.method : 'GET',
      url: request.url,
      label: request.url.split('?')[0] ?? request.url,
      query: [...new Set(query)],
      bearer: hasBearer(headerPairs(request.headers)),
      responses: [{ status, ...(empty ? {} : { body }) }],
    });
  }
  if (notApi > 0) warnings.push(`${String(notApi)} request${notApi === 1 ? ' was' : 's were'} left out because ${notApi === 1 ? 'it' : 'they'} did not answer JSON (pages, scripts, styles, images or failed requests).`);
  if (hosts.size > 1) warnings.push(`The requests went to ${String(hosts.size)} hosts (${[...hosts].sort().slice(0, 4).join(', ')}${hosts.size > 4 ? ', ...' : ''}); only their paths were kept.`);
  if (drafts.some((draft) => /\/\d+(\/|$|\?)|\/[0-9a-f]{8}-[0-9a-f]{4}-/i.test(draft.url))) warnings.push('Number and id segments in paths (like /users/42) became parameters (/users/:id).');
  if (drafts.length === 0) throw new DefinitionError('This HAR file has no requests that answered JSON, so there is nothing to import.');
  return collect(drafts, { format: 'har', title: undefined, text: fileText, warnings, guessIds: true, onePerStatus: true, noun: 'entry' });
}
