import { collect, headerPairs, isRecord, mockHeaders, type DraftRequest, type DraftResponse } from './collect.ts';
import type { ImportedApi } from './openapi.ts';

type Json = Record<string, unknown>;

/** A Mockoon environment file: a `routes` list and the `lastMigration` number Mockoon writes. */
export const isMockoon = (doc: unknown): doc is Json => isRecord(doc) && Array.isArray(doc.routes) && typeof doc.lastMigration === 'number';

/** Mockoon's `endpointPrefix` (`api/v1`) as a base path (`/api/v1`), when it is a plain path. */
function basePathOf(prefix: unknown): string | undefined {
  if (typeof prefix !== 'string') return undefined;
  const trimmed = prefix.trim().replace(/^\/+|\/+$/g, '');
  return trimmed !== '' && /^[A-Za-z0-9._~-]+(\/[A-Za-z0-9._~-]+)*$/.test(trimmed) ? `/${trimmed}` : undefined;
}

/** The folder names of each route, from Mockoon's folder tree. */
function folderNames(doc: Json): Map<string, string> {
  const names = new Map<string, string>();
  const folders = new Map<string, Json>();
  for (const folder of Array.isArray(doc.folders) ? doc.folders : []) if (isRecord(folder) && typeof folder.uuid === 'string') folders.set(folder.uuid, folder);
  const visit = (children: unknown, trail: string[], depth: number): void => {
    if (!Array.isArray(children) || depth > 20) return;
    for (const child of children) {
      if (!isRecord(child) || typeof child.uuid !== 'string') continue;
      if (child.type === 'route' && trail.length > 0) names.set(child.uuid, trail.join(' / '));
      const folder = child.type === 'folder' ? folders.get(child.uuid) : undefined;
      if (folder !== undefined) visit(folder.children, [...trail, String(folder.name ?? '').trim()].filter(Boolean), depth + 1);
    }
  };
  visit(doc.rootChildren, [], 0);
  return names;
}

/**
 * Reads a Mockoon environment: each HTTP route becomes an endpoint and each of its responses a scenario, with its headers
 * and latency. The default response (or the first) answers when no scenario is picked.
 */
export function importMockoon(doc: Json, fileText: string): ImportedApi {
  const warnings: string[] = [];
  const drafts: DraftRequest[] = [];
  const folders = folderNames(doc);
  let rules = false;
  let templates = false;
  let files = false;
  let other = 0;
  for (const route of doc.routes as unknown[]) {
    if (!isRecord(route)) continue;
    if (route.type !== undefined && route.type !== 'http') {
      other += 1;
      continue;
    }
    const endpoint = typeof route.endpoint === 'string' ? route.endpoint : '';
    const list = (Array.isArray(route.responses) ? route.responses : []).filter(isRecord);
    // The default response answers first; the rest follow in the file's order.
    const ordered = [...list.filter((response) => response.default === true), ...list.filter((response) => response.default !== true)];
    const responses: DraftResponse[] = [];
    for (const response of ordered) {
      if (Array.isArray(response.rules) && response.rules.length > 0) rules = true;
      const bodyType = typeof response.bodyType === 'string' ? response.bodyType : 'INLINE';
      let body: unknown = typeof response.body === 'string' ? response.body : undefined;
      if (bodyType !== 'INLINE') {
        files = true;
        body = undefined;
      } else if (typeof body === 'string' && /\{\{[^}]*\}\}/.test(body)) templates = true;
      const headers = mockHeaders(headerPairs(response.headers));
      const status = typeof response.statusCode === 'number' ? response.statusCode : Number(response.statusCode);
      responses.push({
        ...(typeof response.label === 'string' && response.label.trim() !== '' ? { name: response.label } : {}),
        status,
        ...(body === undefined ? {} : { body }),
        ...(headers === undefined ? {} : { headers }),
        ...(typeof response.latency === 'number' && response.latency > 0 ? { delayMs: response.latency } : {}),
      });
    }
    const documentation = typeof route.documentation === 'string' ? route.documentation.trim() : '';
    const folder = typeof route.uuid === 'string' ? folders.get(route.uuid) : undefined;
    drafts.push({
      method: typeof route.method === 'string' ? route.method : '',
      url: `/${endpoint.replace(/^\/+/, '')}`,
      label: `/${endpoint.replace(/^\/+/, '')}`,
      ...(documentation === '' ? {} : { summary: documentation }),
      ...(folder === undefined ? {} : { tags: [folder] }),
      responses,
    });
  }
  if (other > 0) warnings.push(`${String(other)} CRUD or WebSocket route${other === 1 ? ' was' : 's were'} skipped; only HTTP routes are imported.`);
  if (rules) warnings.push('Response rules are not imported. Each response became a scenario you can pick, or give it "when" conditions.');
  if (templates) warnings.push('Mockoon templates ({{...}}) are not run; a body that uses them is kept as plain text, or left out when it is not valid JSON.');
  if (files) warnings.push('Responses that send a file or a data bucket were imported without a body.');
  if (doc.proxyMode === true) warnings.push('Mockoon\'s proxy mode was not imported; set the backend\'s proxy in Settings.');
  return collect(drafts, { format: 'mockoon', title: typeof doc.name === 'string' ? doc.name : undefined, text: fileText, warnings, basePath: basePathOf(doc.endpointPrefix), noun: 'route' });
}
