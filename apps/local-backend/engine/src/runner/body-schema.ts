import { buildOpenApi } from '../openapi.ts';
import type { Backend } from '../schema.ts';
import type { RunnerBodySchema, RunnerRequest } from '../shared/admin-api.ts';

import { sameServer, trimSlash } from './local-token.ts';

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject => typeof value === 'object' && value !== null && !Array.isArray(value);

/** How deep `$ref`s are followed before a schema is cut short (a field that holds its own type, for one). */
const MAX_DEPTH = 8;

/** The schema with each `#/components/schemas/...` reference put in place, so the app needs no lookups. */
function inline(schema: unknown, components: JsonObject, seen: readonly string[] = []): unknown {
  if (Array.isArray(schema)) return schema.map((item) => inline(item, components, seen));
  if (!isObject(schema)) return schema;
  const ref = schema.$ref;
  if (typeof ref === 'string') {
    const name = ref.startsWith('#/components/schemas/') ? ref.slice('#/components/schemas/'.length) : undefined;
    const target = name === undefined ? undefined : components[name];
    if (name === undefined || !isObject(target) || seen.includes(name) || seen.length >= MAX_DEPTH) return { description: name === undefined ? ref : name };
    return inline(target, components, [...seen, name]);
  }
  return Object.fromEntries(Object.entries(schema).map(([key, value]) => [key, inline(value, components, seen)]));
}

/** `/todos/{id}` as a pattern; a template part matches one path segment. */
function pathPattern(template: string): { pattern: RegExp; templates: number } {
  const parts = template.split(/(\{[^}]+\})/);
  let templates = 0;
  const source = parts
    .map((part) => {
      if (/^\{[^}]+\}$/.test(part)) {
        templates += 1;
        return '[^/]+';
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('');
  return { pattern: new RegExp(`^${trimSlash(source)}$`), templates };
}

/**
 * The JSON body this backend's endpoint expects, for a request sent to it (T17.E2 schema hints): the endpoint the
 * method and URL reach on the backend at `baseUrl`, and its request body schema as the OpenAPI document gives it, with
 * references put in place. Empty when the request goes elsewhere or the endpoint takes no JSON body.
 */
export function bodySchemaOf(definition: Backend, request: Pick<RunnerRequest, 'method' | 'url'>, baseUrl: string): RunnerBodySchema {
  let url: URL;
  let base: URL;
  try {
    url = new URL(request.url);
    base = new URL(baseUrl);
  } catch {
    return {};
  }
  if (!sameServer(url, base)) return {};
  const document = buildOpenApi(definition);
  const servers = Array.isArray(document.servers) ? document.servers : [];
  const server = isObject(servers[0]) && typeof servers[0].url === 'string' ? servers[0].url : '/';
  const prefix = `${trimSlash(base.pathname) === '/' ? '' : trimSlash(base.pathname)}${trimSlash(server) === '/' ? '' : trimSlash(server)}`;
  const path = trimSlash(url.pathname);
  if (!path.startsWith(prefix)) return {};
  const rest = path.slice(prefix.length) || '/';
  const method = request.method.toLowerCase();
  const paths = isObject(document.paths) ? document.paths : {};
  let best: { template: string; templates: number; operation: JsonObject } | undefined;
  for (const [template, item] of Object.entries(paths)) {
    if (!isObject(item) || !isObject(item[method])) continue;
    const { pattern, templates } = pathPattern(template);
    if (!pattern.test(rest)) continue;
    if (best === undefined || templates < best.templates) best = { template, templates, operation: item[method] };
  }
  if (best === undefined) return {};
  const endpoint = `${request.method.toUpperCase()} ${prefix}${best.template}`;
  const body = best.operation.requestBody;
  const media = isObject(body) && isObject(body.content) ? body.content['application/json'] : undefined;
  if (!isObject(media)) return { endpoint };
  const components = isObject(document.components) && isObject(document.components.schemas) ? document.components.schemas : {};
  return {
    endpoint,
    required: isObject(body) && body.required === true,
    ...(media.schema === undefined ? {} : { schema: inline(media.schema, components) }),
    ...(media.example === undefined ? {} : { example: media.example }),
  };
}
