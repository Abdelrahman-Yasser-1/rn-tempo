import { STATUS_CODES } from 'node:http';

import { BRAND } from '../brand.ts';
import { generateFromSchema } from '../import/generate.ts';
import { buildOpenApi } from '../openapi.ts';
import { wrapperOf } from '../responses.ts';
import type { Backend, Endpoint } from '../schema.ts';

/**
 * T17.H5: the backend as a Postman collection (v2.1), built from the same OpenAPI document as `/__docs/openapi.json`, so
 * every endpoint type and the content routes are in it. Each operation is one request in a folder named after its first
 * tag. `{{baseUrl}}` holds the backend's address, `{{token}}` the bearer token and, when the backend asks for an access
 * key, `{{accessKey}}`. Saved responses come from the document's examples and from the endpoints' scenarios; a scenario's
 * response carries the `x-tempo-scenario` header in its request, so the request that picks it is one click away.
 */

export const POSTMAN_SCHEMA_URL = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
const SCENARIO_HEADER = 'x-tempo-scenario';
const ACCESS_KEY_HEADER = 'x-tempo-access-key';
const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
/** How deep `$ref`s are followed when a request body example is made from a schema. Deeper (or circular) parts become `{}`. */
const MAX_REF_DEPTH = 8;

type Obj = Record<string, unknown>;
type KeyValue = { key: string; value: string; disabled?: boolean; description?: string; type?: string };

export interface PostmanOptions {
  /** The address requests go to, put in the `baseUrl` variable: origin, prefix and base path (`https://127.0.0.1:8443/api`). */
  baseUrl: string;
  /** The public path prefix (a team server's `/b/<id>`); passed on to the OpenAPI document. */
  prefix?: string;
}

const isObj = (value: unknown): value is Obj => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value : value === undefined || value === null ? '' : JSON.stringify(value));
const pretty = (value: unknown): string => JSON.stringify(value, null, 2);
const statusText = (code: number): string => STATUS_CODES[code] ?? 'Response';

/** Replaces `$ref: '#/components/schemas/X'` with the schema itself, so the example generator sees the whole shape. */
function inline(schema: unknown, schemas: Obj, depth = 0): unknown {
  if (Array.isArray(schema)) return schema.map((item) => inline(item, schemas, depth));
  if (!isObj(schema)) return schema;
  const ref = schema.$ref;
  if (typeof ref === 'string') {
    const name = ref.startsWith('#/components/schemas/') ? ref.slice('#/components/schemas/'.length) : undefined;
    if (name === undefined || depth >= MAX_REF_DEPTH || !Object.hasOwn(schemas, name)) return {};
    return inline(schemas[name], schemas, depth + 1);
  }
  return Object.fromEntries(Object.entries(schema).map(([key, value]) => [key, inline(value, schemas, depth)]));
}

/** `/orders/{id}` as Postman writes it: `/orders/:id`. */
const postmanPath = (path: string): string => path.replace(/\{([^{}]+)\}/g, ':$1');

function exampleOf(media: Obj, schemas: Obj, seed: string): unknown {
  if (media.example !== undefined) return media.example;
  if (isObj(media.examples)) {
    const first = Object.values(media.examples)[0];
    if (isObj(first) && first.value !== undefined) return first.value;
  }
  return media.schema === undefined ? undefined : generateFromSchema(inline(media.schema, schemas), seed);
}

interface Built {
  url: Obj;
  header: KeyValue[];
  body?: Obj;
}

/** The request part of an item: URL with query and path variables, headers and body. */
function buildRequest(path: string, op: Obj, schemas: Obj, seed: string, accessKey: boolean): Built {
  const parameters = (Array.isArray(op.parameters) ? op.parameters : []).filter(isObj);
  const query: KeyValue[] = [];
  const variable: KeyValue[] = [];
  const header: KeyValue[] = [];
  for (const parameter of parameters) {
    const name = text(parameter.name);
    const schema = isObj(parameter.schema) ? parameter.schema : {};
    const value = parameter.example ?? schema.default ?? schema.example;
    const entry: KeyValue = { key: name, value: text(value), ...(typeof parameter.description === 'string' ? { description: parameter.description } : {}) };
    if (parameter.in === 'path') variable.push(entry);
    else if (parameter.in === 'query') query.push({ ...entry, ...(parameter.required === true ? {} : { disabled: true }) });
    else if (parameter.in === 'header') header.push({ ...entry, ...(parameter.required === true ? {} : { disabled: true }) });
  }
  if (accessKey) header.push({ key: ACCESS_KEY_HEADER, value: '{{accessKey}}' });
  const route = postmanPath(path === '/' ? '' : path);
  const enabled = query.filter((entry) => entry.disabled !== true);
  const raw = `{{baseUrl}}${route}${enabled.length === 0 ? '' : `?${enabled.map((entry) => `${entry.key}=${entry.value}`).join('&')}`}`;
  const url: Obj = {
    raw,
    host: ['{{baseUrl}}'],
    path: route.split('/').filter((segment) => segment !== ''),
    ...(query.length === 0 ? {} : { query }),
    ...(variable.length === 0 ? {} : { variable }),
  };
  const content = isObj(op.requestBody) && isObj(op.requestBody.content) ? op.requestBody.content : undefined;
  let body: Obj | undefined;
  const json = content?.['application/json'];
  const form = content?.['multipart/form-data'];
  if (isObj(json)) {
    const example = exampleOf(json, schemas, `${seed}|request`);
    header.push({ key: 'Content-Type', value: 'application/json' });
    body = { mode: 'raw', raw: example === undefined ? '{}' : pretty(example), options: { raw: { language: 'json' } } };
  } else if (isObj(form)) {
    const schema = inline(form.schema, schemas);
    const properties = isObj(schema) && isObj(schema.properties) ? schema.properties : {};
    body = {
      mode: 'formdata',
      formdata: Object.entries(properties).map(([key, value]) =>
        isObj(value) && value.format === 'binary' ? { key, type: 'file', src: [] } : { key, type: 'text', value: '' },
      ),
    };
  }
  return { url, header, ...(body === undefined ? {} : { body }) };
}

/** A saved response's copy of the request, without the description that the request itself already carries. */
const original = ({ description: _description, ...request }: Obj): Obj => request;

/** The saved responses of one operation: the document's examples, then the endpoint's scenarios that it can show as they are served. */
function buildResponses(op: Obj, request: Obj, endpoint: Endpoint | undefined, definition: Backend, schemas: Obj, seed: string): Obj[] {
  const responses: Obj[] = [];
  const documented = isObj(op.responses) ? op.responses : {};
  for (const [status, response] of Object.entries(documented)) {
    const code = Number(status);
    if (!Number.isInteger(code) || !isObj(response) || !isObj(response.content)) continue;
    const success = code >= 200 && code < 300;
    // An example the document has, for any status; for the first 2xx answer one made from its schema when it has none.
    let found = Object.entries(response.content).find(([, value]) => isObj(value) && value.example !== undefined);
    let body: unknown = found === undefined ? undefined : (found[1] as Obj).example;
    if (found === undefined && success && !responses.some((saved) => saved.name === 'Normal answer')) {
      const json = response.content['application/json'];
      if (isObj(json) && json.schema !== undefined) {
        found = ['application/json', json];
        body = exampleOf(json, schemas, `${seed}|${status}`);
      }
    }
    if (found === undefined || body === undefined) continue;
    responses.push({
      name: success ? 'Normal answer' : `${String(code)} ${statusText(code)}`,
      originalRequest: original(request),
      status: statusText(code),
      code,
      _postman_previewlanguage: 'json',
      header: [{ key: 'Content-Type', value: found[0] }],
      body: pretty(body),
    });
  }
  if (endpoint === undefined) return responses;
  // A 2xx scenario's body is put inside the success wrapper when it is served; it is shown only when there is no wrapper.
  const wrapped = wrapperOf(definition, endpoint) !== undefined;
  const success = 'status' in endpoint && typeof endpoint.status === 'number' ? endpoint.status : 200;
  for (const [name, scenario] of Object.entries(endpoint.scenarios).sort(([a], [b]) => a.localeCompare(b))) {
    const code = scenario.status ?? success;
    if (scenario.body === undefined || (wrapped && code >= 200 && code < 300)) continue;
    const header = Array.isArray(request.header) ? request.header : [];
    responses.push({
      name,
      originalRequest: { ...original(request), header: [...header, { key: SCENARIO_HEADER, value: name }] },
      status: statusText(code),
      code,
      _postman_previewlanguage: 'json',
      header: [
        { key: 'Content-Type', value: 'application/json' },
        ...Object.entries(scenario.headers ?? {}).map(([key, value]) => ({ key, value: String(value) })),
      ],
      body: pretty(scenario.body),
      ...(scenario.description === undefined ? {} : { description: scenario.description }),
    });
  }
  return responses;
}

/** The backend as a Postman v2.1 collection. The same definition always gives the same collection. */
export function buildPostmanCollection(definition: Backend, options: PostmanOptions): Obj {
  const document = buildOpenApi(definition, options.prefix === undefined ? {} : { prefix: options.prefix }) as Obj;
  const schemas = isObj(document.components) && isObj(document.components.schemas) ? document.components.schemas : {};
  const accessKey = definition.publicAccess === 'key';
  const byOperation = new Map(definition.endpoints.map((endpoint) => [endpoint.id.replaceAll(':', '_'), endpoint]));
  const folders = new Map<string, Obj[]>();
  const loose: Obj[] = [];
  let bearer = false;
  const paths = isObj(document.paths) ? document.paths : {};
  for (const [path, item] of Object.entries(paths)) {
    if (!isObj(item)) continue;
    for (const method of METHODS) {
      const op = item[method];
      if (!isObj(op)) continue;
      const operationId = text(op.operationId);
      // An alias answers the same as its endpoint: one request is enough.
      if (operationId.endsWith('_alias')) continue;
      const secured = Array.isArray(op.security) && op.security.some((entry) => isObj(entry) && 'bearerAuth' in entry);
      bearer ||= secured;
      const built = buildRequest(path, op, schemas, operationId || `${method} ${path}`, accessKey);
      const request: Obj = {
        method: method.toUpperCase(),
        header: built.header,
        url: built.url,
        ...(built.body === undefined ? {} : { body: built.body }),
        auth: secured ? { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}', type: 'string' }] } : { type: 'noauth' },
        ...(typeof op.description === 'string' ? { description: op.description } : {}),
      };
      const entry: Obj = {
        name: typeof op.summary === 'string' && op.summary !== '' ? op.summary : `${method.toUpperCase()} ${path}`,
        request,
        response: buildResponses(op, request, byOperation.get(operationId), definition, schemas, operationId || `${method} ${path}`),
      };
      const tag = Array.isArray(op.tags) && typeof op.tags[0] === 'string' ? op.tags[0] : undefined;
      if (tag === undefined) loose.push(entry);
      else folders.set(tag, [...(folders.get(tag) ?? []), entry]);
    }
  }
  const variable: KeyValue[] = [
    { key: 'baseUrl', value: options.baseUrl, type: 'string' },
    ...(bearer ? [{ key: 'token', value: '', type: 'string' }] : []),
    ...(accessKey ? [{ key: 'accessKey', value: '', type: 'string' }] : []),
  ];
  return {
    info: {
      name: definition.name,
      description: `Exported from ${BRAND.product.name}. A local development server: do not use its data or credentials anywhere else.`,
      schema: POSTMAN_SCHEMA_URL,
    },
    item: [...[...folders].sort(([a], [b]) => a.localeCompare(b)).map(([name, item]) => ({ name, item })), ...loose],
    variable,
  };
}

/** Postman's file name for a collection: `<name>.postman_collection.json`, with anything but letters, digits, `-` and `_` made `-`. */
export const postmanFileName = (name: string): string => `${name.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'backend'}.postman_collection.json`;

/** Checks a caller-supplied base URL: `http:` or `https:`, no user name, password, query or fragment. Returns it without a trailing `/`. */
export function checkBaseUrl(raw: string): string | undefined {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return undefined;
  }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username !== '' || url.password !== '' || url.search !== '' || url.hash !== '') return undefined;
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}
