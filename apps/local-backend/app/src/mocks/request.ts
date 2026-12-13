import type { CollectionDef, EndpointDef, FieldDef, JsonSchema, RequestSchemas } from '../api/types';

/** One row of a Request table: a path param, a query param or a body field. */
export interface FieldRow {
  name: string;
  type: string;
  required: boolean;
  example?: string;
}

/** One request header as the Request tab edits it. `key` only keeps the rows apart while editing. */
export interface HeaderRow {
  key: string;
  name: string;
  example: string;
  required: boolean;
}

/** The engine's limits on request headers (`RequestSchemas.headers` in engine/src/schema.ts). */
export const HEADER_LIMITS = { count: 50, name: 200, example: 2000 } as const;

/** The `:name` segments of an Express-style path, in order and without repeats. */
export function pathParams(path: string): string[] {
  const names: string[] = [];
  for (const match of path.matchAll(/:([A-Za-z0-9_]+)/g)) {
    const name = match[1];
    if (name !== undefined && !names.includes(name)) names.push(name);
  }
  return names;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A short type label for a JSON Schema: its type, its format or enum, and a minimum when there is one. */
export function schemaType(schema: unknown): string {
  if (!isRecord(schema)) return 'any';
  if (Array.isArray(schema.enum)) return `one of ${schema.enum.map(String).join(', ')}`;
  const raw = schema.type;
  const type = Array.isArray(raw) ? raw.filter((part) => part !== 'null').map(String).join(' or ') : typeof raw === 'string' ? raw : 'any';
  const format = typeof schema.format === 'string' ? ` (${schema.format})` : '';
  const minimum = typeof schema.minimum === 'number' ? ` ≥ ${String(schema.minimum)}` : '';
  return `${type}${format}${minimum}`;
}

const exampleOf = (schema: unknown): string | undefined => {
  if (!isRecord(schema)) return undefined;
  const first: unknown = Array.isArray(schema.examples) ? schema.examples[0] : undefined;
  const value = schema.example ?? first ?? schema.default;
  if (value === undefined) return undefined;
  return typeof value === 'string' ? value : JSON.stringify(value);
};

/** The properties of an object JSON Schema as rows, with the ones it lists as required. */
export function schemaRows(schema: JsonSchema | undefined): FieldRow[] {
  if (schema === undefined || !isRecord(schema.properties)) return [];
  const required = new Set(Array.isArray(schema.required) ? schema.required.map(String) : []);
  return Object.entries(schema.properties).map(([name, property]) => {
    const example = exampleOf(property);
    return { name, type: schemaType(property), required: required.has(name), ...(example === undefined ? {} : { example }) };
  });
}

/** The path params of an endpoint: every `:name` in its path, typed by the request's params schema where it has one. */
export function paramRows(endpoint: EndpointDef): FieldRow[] {
  const typed = new Map(schemaRows(endpoint.type === 'static' ? endpoint.request?.params : undefined).map((row) => [row.name, row]));
  return pathParams(endpoint.path).map((name) => ({ ...(typed.get(name) ?? { name, type: 'string' }), required: true }));
}

function fieldType(field: FieldDef): string {
  if (field.type === 'enum' && field.enumValues !== undefined) return `one of ${field.enumValues.join(', ')}`;
  if (field.type === 'relation') return `relation → ${field.relationTo ?? '?'}`;
  return field.type;
}

/** Whether a `crud` endpoint reads a body: create and update do. */
export const crudTakesBody = (endpoint: EndpointDef): boolean => endpoint.type === 'crud' && (endpoint.action === 'create' || endpoint.action === 'update');

/**
 * The body fields of a `crud` endpoint, from its collection. A field is required when the collection says so and it has no
 * default, except on PATCH, which changes only the fields it sends.
 */
export function collectionRows(endpoint: EndpointDef, collection: CollectionDef | undefined): FieldRow[] {
  if (collection === undefined || !crudTakesBody(endpoint)) return [];
  return collection.fields.map((field) => ({
    name: field.name,
    type: fieldType(field),
    required: field.required === true && field.default === undefined && endpoint.method !== 'PATCH',
  }));
}

/** The request headers of an endpoint as editable rows. */
export function headerRows(endpoint: EndpointDef): HeaderRow[] {
  const headers = endpoint.type === 'static' ? (endpoint.request?.headers ?? []) : [];
  return headers.map((header, index) => ({ key: `h${String(index)}`, name: header.name, example: header.example ?? '', required: header.required === true }));
}

/** The example body as text for the editor: pretty JSON, or empty when there is none. */
export const exampleText = (endpoint: EndpointDef): string => {
  const example = endpoint.type === 'static' ? endpoint.request?.example : undefined;
  return example === undefined ? '' : JSON.stringify(example, null, 2);
};

/** Parses the example text: `undefined` for an empty box, `{ error }` when it is not JSON. */
export function parseExample(text: string): { value: unknown } | { error: string } | undefined {
  if (text.trim() === '') return undefined;
  try {
    return { value: JSON.parse(text) as unknown };
  } catch {
    return { error: 'not valid JSON' };
  }
}

/** What is wrong with the header rows, if anything, in one sentence. `signIn` says whether Needs sign-in adds Authorization. */
export function headerProblem(rows: readonly HeaderRow[], signIn: boolean): string | null {
  if (rows.length > HEADER_LIMITS.count) return `A route can describe at most ${String(HEADER_LIMITS.count)} headers.`;
  const seen = new Set<string>();
  for (const row of rows) {
    const name = row.name.trim();
    if (name === '') return 'Every header needs a name.';
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)) return `"${name}" is not a header name.`;
    if (name.length > HEADER_LIMITS.name) return `A header name has at most ${String(HEADER_LIMITS.name)} characters.`;
    if (row.example.length > HEADER_LIMITS.example) return `A header example has at most ${String(HEADER_LIMITS.example)} characters.`;
    const lower = name.toLowerCase();
    if (signIn && lower === 'authorization') return 'Needs sign-in already adds the Authorization header.';
    if (seen.has(lower)) return `"${name}" is listed twice.`;
    seen.add(lower);
  }
  return null;
}

/** The changes the Request tab saves: sign-in, and for a fixed response its headers and example body. */
export interface RequestDraft {
  signIn: boolean;
  headers: readonly HeaderRow[];
  example: unknown;
}

/**
 * The endpoint with the draft applied, for `PUT /endpoints/:id`. Keys left empty are removed, so a route with nothing
 * described keeps no `request` at all; every other key of the endpoint and its request is kept as it was.
 */
export function withDraft(endpoint: EndpointDef, draft: RequestDraft): EndpointDef {
  const next: EndpointDef = { ...endpoint };
  if (draft.signIn) next.auth = 'bearer';
  else if (endpoint.auth !== undefined) next.auth = 'none';
  if (next.type !== 'static') return next;
  const request: RequestSchemas = { ...next.request };
  delete request.headers;
  delete request.example;
  const headers = draft.headers.map((row) => ({
    name: row.name.trim(),
    required: row.required,
    ...(row.example === '' ? {} : { example: row.example }),
  }));
  if (headers.length > 0) request.headers = headers;
  if (draft.example !== undefined) request.example = draft.example;
  if (Object.keys(request).length === 0) delete next.request;
  else next.request = request;
  return next;
}
