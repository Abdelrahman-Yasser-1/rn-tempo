import { DefinitionError } from '../schema.ts';

import { collect, headerPairs, hasBearer, isRecord, queryNames, type DraftRequest, type DraftResponse } from './collect.ts';
import type { ImportedApi } from './openapi.ts';

type Json = Record<string, unknown>;

/** A Postman collection v2.0 or v2.1 (`info.schema` names it). */
export function postmanVersion(doc: unknown): '2.0' | '2.1' | undefined {
  if (!isRecord(doc) || !isRecord(doc.info) || typeof doc.info.schema !== 'string') return undefined;
  const match = /schema\.(?:getpostman|postman)\.com\/json\/collection\/v(2\.[01])/i.exec(doc.info.schema);
  return match === null ? undefined : (match[1] as '2.0' | '2.1');
}

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/** The URL text of a request: a string, or `{ raw }`, or `{ host, path }` put back together. */
function urlOf(url: unknown): { raw: string; query: string[] } {
  if (typeof url === 'string') return { raw: url, query: queryNames(url) };
  if (!isRecord(url)) return { raw: '', query: [] };
  const query = Array.isArray(url.query) ? url.query.filter((entry): entry is Json => isRecord(entry) && entry.disabled !== true && typeof entry.key === 'string').map((entry) => String(entry.key)) : [];
  if (url.path !== undefined || url.host !== undefined) {
    const host = Array.isArray(url.host) ? url.host.map(String).join('.') : (text(url.host) ?? '');
    const path = Array.isArray(url.path) ? url.path.map((part) => (isRecord(part) ? String(part.value ?? '') : String(part))).join('/') : (text(url.path) ?? '');
    const scheme = text(url.protocol);
    const start = host.startsWith('{{') || host === '' ? host : `${scheme ?? 'https'}://${host}`;
    return { raw: `${start}/${path.replace(/^\/+/, '')}`, query: query.length > 0 ? query : queryNames(text(url.raw) ?? '') };
  }
  const raw = text(url.raw) ?? '';
  return { raw, query: query.length > 0 ? query : queryNames(raw) };
}

/** `bearer` and `oauth2` sign in with a bearer token; other kinds are named in a warning. */
function authKind(auth: unknown): string | undefined {
  return isRecord(auth) && typeof auth.type === 'string' ? auth.type : undefined;
}

/** Reads a Postman collection: folders become tags, saved examples become scenarios. */
export function importPostman(doc: Json, fileText: string): ImportedApi {
  const version = postmanVersion(doc);
  if (version === undefined) throw new DefinitionError('This is not a Postman collection v2.0 or v2.1.');
  const warnings: string[] = [];
  const drafts: DraftRequest[] = [];
  const otherAuth = new Set<string>();
  const variables: Record<string, string> = {};
  if (Array.isArray(doc.variable)) {
    for (const entry of doc.variable) if (isRecord(entry) && typeof entry.key === 'string' && typeof entry.value === 'string') variables[entry.key] = entry.value;
  }
  let scripts = false;

  const walk = (items: unknown, folders: string[], inherited: string | undefined, depth: number): void => {
    if (!Array.isArray(items) || depth > 20) return;
    for (const item of items) {
      if (!isRecord(item)) continue;
      const own = authKind(item.auth) ?? authKind(isRecord(item.request) ? item.request.auth : undefined);
      if (Array.isArray(item.event) && item.event.length > 0) scripts = true;
      if (Array.isArray(item.item)) {
        walk(item.item, [...folders, String(item.name ?? '').trim()].filter(Boolean), authKind(item.auth) ?? inherited, depth + 1);
        continue;
      }
      const request = isRecord(item.request) ? item.request : typeof item.request === 'string' ? { url: item.request, method: 'GET' } : undefined;
      if (request === undefined) continue;
      const name = String(item.name ?? '').trim();
      const auth = own ?? inherited;
      if (auth !== undefined && !['bearer', 'oauth2', 'noauth'].includes(auth)) otherAuth.add(auth);
      const url = urlOf(request.url);
      const responses: DraftResponse[] = [];
      for (const example of Array.isArray(item.response) ? item.response : []) {
        if (!isRecord(example)) continue;
        const status = typeof example.code === 'number' ? example.code : Number(example.code);
        responses.push({ ...(typeof example.name === 'string' ? { name: example.name } : {}), status, body: example.body });
      }
      drafts.push({
        method: text(request.method) ?? 'GET',
        url: url.raw,
        label: name === '' ? url.raw : `"${name}"`,
        ...(name === '' ? {} : { summary: name }),
        ...(folders.length === 0 ? {} : { tags: [folders.join(' / ')] }),
        query: url.query,
        bearer: auth === 'bearer' || auth === 'oauth2' || (auth === undefined && hasBearer(headerPairs(request.header))),
        responses,
      });
    }
  };
  walk(doc.item, [], authKind(doc.auth), 0);
  if (Array.isArray(doc.event) && doc.event.length > 0) scripts = true;
  if (scripts) warnings.push('Pre-request and test scripts are not run; they were skipped.');
  if (otherAuth.size > 0) warnings.push(`Some requests sign in with ${[...otherAuth].sort().join(', ')}. The backend has no such sign-in, so those endpoints accept anyone.`);
  const info = isRecord(doc.info) ? doc.info : {};
  return collect(drafts, { format: version === '2.0' ? 'postman-2.0' : 'postman-2.1', title: text(info.name), text: fileText, warnings, variables });
}
