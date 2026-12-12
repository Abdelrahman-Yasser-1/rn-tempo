import { collect, isRecord, queryNames, type DraftRequest, type DraftResponse } from './collect.ts';
import type { ImportedApi } from './openapi.ts';

type Json = Record<string, unknown>;

/** Whether an item list holds Bruno requests or folders, looking a few levels down. */
function hasBrunoItems(items: unknown, depth = 0): boolean {
  if (!Array.isArray(items) || depth > 5) return false;
  return items.some((item) => isRecord(item) && (item.type === 'http-request' || item.type === 'graphql-request' || (item.type === 'folder' && hasBrunoItems(item.items, depth + 1))));
}

/** A Bruno collection exported as JSON (`brunoConfig`, or `items` of type `http-request`). */
export const isBruno = (doc: unknown): doc is Json => isRecord(doc) && Array.isArray(doc.items) && (isRecord(doc.brunoConfig) || hasBrunoItems(doc.items));

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/** A saved example's body: Bruno keeps `{ type, content }`, where content is text or already JSON. */
function exampleBody(body: unknown): unknown {
  if (isRecord(body) && 'content' in body) return body.content;
  return body;
}

/** The first environment's enabled values, so a `{{baseUrl}}` that holds a path keeps it. */
function variablesOf(doc: Json): Record<string, string> {
  const out: Record<string, string> = {};
  const first = Array.isArray(doc.environments) ? doc.environments.find(isRecord) : undefined;
  if (first === undefined || !Array.isArray(first.variables)) return out;
  for (const entry of first.variables) {
    if (isRecord(entry) && entry.enabled !== false && entry.secret !== true && typeof entry.name === 'string' && typeof entry.value === 'string') out[entry.name] = entry.value;
  }
  return out;
}

/**
 * Reads a Bruno collection exported as JSON (Bruno's collection menu, Export, Bruno collection). Folders become tags,
 * saved examples become scenarios. A folder of `.bru` files is not read: export the collection first.
 */
export function importBruno(doc: Json, fileText: string): ImportedApi {
  const warnings: string[] = [];
  const drafts: DraftRequest[] = [];
  let graphql = 0;

  const walk = (items: unknown, folders: string[], inheritedBearer: boolean, depth: number): void => {
    if (!Array.isArray(items) || depth > 20) return;
    for (const item of items) {
      if (!isRecord(item)) continue;
      const request = isRecord(item.request) ? item.request : undefined;
      const auth = request !== undefined && isRecord(request.auth) ? request.auth : isRecord(item.root) && isRecord(item.root.request) && isRecord(item.root.request.auth) ? item.root.request.auth : undefined;
      const mode = auth === undefined ? undefined : text(auth.mode);
      const bearer = mode === undefined || mode === 'inherit' ? inheritedBearer : mode === 'bearer' || mode === 'oauth2';
      if (item.type === 'folder') {
        walk(item.items, [...folders, String(item.name ?? '').trim()].filter(Boolean), bearer, depth + 1);
        continue;
      }
      if (item.type === 'graphql-request') {
        graphql += 1;
        continue;
      }
      if (item.type !== 'http-request' || request === undefined) continue;
      const url = text(request.url) ?? '';
      const name = String(item.name ?? '').trim();
      const params = Array.isArray(request.params) ? request.params.filter((entry): entry is Json => isRecord(entry) && entry.enabled !== false && entry.type !== 'path' && typeof entry.name === 'string').map((entry) => String(entry.name)) : [];
      const responses: DraftResponse[] = [];
      for (const example of Array.isArray(item.examples) ? item.examples : []) {
        if (!isRecord(example) || !isRecord(example.response)) continue;
        const response = example.response;
        responses.push({ ...(typeof example.name === 'string' ? { name: example.name } : {}), status: Number(response.status), body: exampleBody(response.body) });
      }
      drafts.push({
        method: text(request.method) ?? 'GET',
        url,
        label: name === '' ? url : `"${name}"`,
        ...(name === '' ? {} : { summary: name }),
        ...(folders.length === 0 ? {} : { tags: [folders.join(' / ')] }),
        query: [...new Set([...params, ...queryNames(url)])],
        bearer,
        responses,
      });
    }
  };
  const rootAuth = isRecord(doc.root) && isRecord(doc.root.request) && isRecord(doc.root.request.auth) ? text(doc.root.request.auth.mode) : undefined;
  walk(doc.items, [], rootAuth === 'bearer' || rootAuth === 'oauth2', 0);
  if (graphql > 0) warnings.push(`${String(graphql)} GraphQL request${graphql === 1 ? ' was' : 's were'} skipped; add a GraphQL endpoint for them instead.`);
  return collect(drafts, { format: 'bruno', title: text(doc.name), text: fileText, warnings, variables: variablesOf(doc) });
}
