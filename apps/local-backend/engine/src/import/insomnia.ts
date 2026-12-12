import { DefinitionError } from '../schema.ts';

import { collect, isRecord, queryNames, type DraftRequest } from './collect.ts';
import type { ImportedApi } from './openapi.ts';

type Json = Record<string, unknown>;

/** An Insomnia export: v4 (`__export_format: 4`, a flat `resources` list) or v5 (`type: collection.insomnia.rest/5.0`). */
export function insomniaVersion(doc: unknown): 4 | 5 | 'spec' | undefined {
  if (!isRecord(doc)) return undefined;
  if (doc._type === 'export' && Array.isArray(doc.resources)) return 4;
  if (typeof doc.type === 'string') {
    if (/^collection\.insomnia\.rest\/5\./.test(doc.type)) return 5;
    if (/^spec\.insomnia\.rest\/5\./.test(doc.type)) return 'spec';
  }
  return undefined;
}

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
const bearerOf = (auth: unknown): boolean => isRecord(auth) && auth.disabled !== true && (auth.type === 'bearer' || auth.type === 'oauth2');
const paramNames = (list: unknown): string[] =>
  Array.isArray(list) ? list.filter((entry): entry is Json => isRecord(entry) && entry.disabled !== true && typeof entry.name === 'string' && entry.name !== '').map((entry) => String(entry.name)) : [];

/** Environment values (`base_url`), so a `{{ _.base_url }}` that holds a path keeps it. */
function variablesOf(data: unknown, into: Record<string, string>): void {
  if (!isRecord(data)) return;
  for (const [key, value] of Object.entries(data)) if (typeof value === 'string') into[key] = value;
}

/**
 * Reads an Insomnia v4 or v5 export. Request groups become tags. Insomnia keeps no example responses, so every endpoint
 * answers 200 with an empty object until you edit it.
 */
export function importInsomnia(doc: Json, fileText: string): ImportedApi {
  const version = insomniaVersion(doc);
  if (version === 'spec') throw new DefinitionError('This Insomnia file holds an API design document. Import its OpenAPI file instead (export the document as OpenAPI from Insomnia).');
  if (version === undefined) throw new DefinitionError('This is not an Insomnia v4 or v5 export.');
  const warnings: string[] = [];
  const drafts: DraftRequest[] = [];
  const variables: Record<string, string> = {};
  let title: string | undefined;
  let other = 0;

  const request = (item: Json, folders: string[], inheritedBearer: boolean): void => {
    const url = text(item.url) ?? '';
    const name = (text(item.name) ?? '').trim();
    const authentication = item.authentication;
    drafts.push({
      method: text(item.method) ?? 'GET',
      url,
      label: name === '' ? url : `"${name}"`,
      ...(name === '' ? {} : { summary: name }),
      ...(folders.length === 0 ? {} : { tags: [folders.join(' / ')] }),
      query: [...new Set([...paramNames(item.parameters), ...queryNames(url)])],
      bearer: isRecord(authentication) && typeof authentication.type === 'string' && authentication.type !== 'inherit' ? bearerOf(authentication) : inheritedBearer,
      responses: [],
    });
  };

  if (version === 4) {
    const resources = (doc.resources as unknown[]).filter(isRecord);
    const byId = new Map(resources.map((resource) => [String(resource._id), resource]));
    const trail = (parentId: unknown): { folders: string[]; bearer: boolean } => {
      const folders: string[] = [];
      let bearer = false;
      let decided = false;
      let current = typeof parentId === 'string' ? byId.get(parentId) : undefined;
      for (let depth = 0; current !== undefined && current._type === 'request_group' && depth < 20; depth += 1) {
        folders.unshift(String(current.name ?? '').trim());
        if (!decided && isRecord(current.authentication) && typeof current.authentication.type === 'string' && current.authentication.type !== 'inherit') {
          bearer = bearerOf(current.authentication);
          decided = true;
        }
        current = typeof current.parentId === 'string' ? byId.get(current.parentId) : undefined;
      }
      return { folders: folders.filter(Boolean), bearer };
    };
    for (const resource of resources) {
      if (resource._type === 'workspace' && title === undefined) title = text(resource.name);
      else if (resource._type === 'environment') variablesOf(resource.data, variables);
      else if (resource._type === 'request') {
        const { folders, bearer } = trail(resource.parentId);
        request(resource, folders, bearer);
      } else if (['grpc_request', 'websocket_request', 'graphql_request'].includes(String(resource._type))) other += 1;
    }
  } else {
    title = text(doc.name);
    if (isRecord(doc.environments)) variablesOf(doc.environments.data, variables);
    const walk = (items: unknown, folders: string[], bearer: boolean, depth: number): void => {
      if (!Array.isArray(items) || depth > 20) return;
      for (const item of items) {
        if (!isRecord(item)) continue;
        if (Array.isArray(item.children)) {
          const own = isRecord(item.authentication) && typeof item.authentication.type === 'string' && item.authentication.type !== 'inherit' ? bearerOf(item.authentication) : bearer;
          walk(item.children, [...folders, String(item.name ?? '').trim()].filter(Boolean), own, depth + 1);
        } else if (typeof item.url === 'string') request(item, folders, bearer);
        else other += 1;
      }
    };
    walk(doc.collection, [], false, 0);
  }
  if (other > 0) warnings.push(`${String(other)} gRPC, WebSocket or other non-HTTP request${other === 1 ? ' was' : 's were'} skipped.`);
  return collect(drafts, { format: version === 4 ? 'insomnia-4' : 'insomnia-5', title, text: fileText, warnings, variables });
}
