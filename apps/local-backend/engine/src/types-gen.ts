import { BRAND } from './brand.ts';
import { buildOpenApi } from './openapi.ts';
import type { Backend } from './schema.ts';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** How deep a schema is followed before it becomes `unknown`, so a huge imported schema cannot blow up the file. */
const MAX_DEPTH = 12;
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const REF = /^#\/components\/schemas\/([^/]+)$/;
const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'] as const;

/** The file name the CLI, the admin route and the app suggest. */
export const TYPES_FILE_NAME = 'api-types.ts';

const pascal = (text: string): string => {
  const name = text
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  return /^[A-Za-z]/.test(name) ? name : `T${name}`;
};

const key = (name: string): string => (IDENTIFIER.test(name) ? name : JSON.stringify(name));

/** A one-line doc comment, or nothing. `*\/` never reaches the file. */
const doc = (text: unknown, indent: string): string => {
  if (typeof text !== 'string' || text.trim() === '') return '';
  const line = text.replace(/\s+/g, ' ').trim().replaceAll('*/', '* /').slice(0, 300);
  return `${indent}/** ${line} */\n`;
};

const literal = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null ? JSON.stringify(value) : 'unknown');

const union = (parts: string[]): string => {
  const unique = [...new Set(parts)];
  if (unique.includes('unknown')) return 'unknown';
  return unique.length === 0 ? 'never' : unique.join(' | ');
};

/** Whether a type has a `|` or `&` outside every bracket, so it needs parentheses before `[]`. */
function hasTopLevelOperator(type: string): boolean {
  let depth = 0;
  let quoted = false;
  for (let index = 0; index < type.length; index += 1) {
    const char = type.charAt(index);
    if (quoted) {
      if (char === '\\') index += 1;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if ('{[(<'.includes(char)) depth += 1;
    else if ('}])>'.includes(char)) depth -= 1;
    else if (depth === 0 && (char === '|' || char === '&')) return true;
  }
  return false;
}

const wrapForArray = (type: string): string => (hasTopLevelOperator(type) ? `(${type})` : type);

/** The TypeScript type of a JSON Schema (OpenAPI 3.1 flavour). `names` maps component names to type names. */
function typeOf(schema: unknown, names: Map<string, string>, depth: number, indent: string): string {
  if (schema === true || schema === undefined) return 'unknown';
  if (!isObject(schema) || depth > MAX_DEPTH) return 'unknown';
  if (typeof schema.$ref === 'string') {
    const match = REF.exec(schema.$ref);
    return match?.[1] === undefined ? 'unknown' : (names.get(decodeURIComponent(match[1])) ?? 'unknown');
  }
  if ('const' in schema) return literal(schema.const);
  if (Array.isArray(schema.enum)) return union(schema.enum.map(literal));
  const next = (inner: unknown): string => typeOf(inner, names, depth + 1, indent);
  for (const combiner of ['oneOf', 'anyOf'] as const) {
    const options = schema[combiner];
    if (Array.isArray(options) && options.length > 0) return union(options.map(next));
  }
  if (Array.isArray(schema.allOf) && schema.allOf.length > 0) {
    const parts = schema.allOf.map(next);
    return parts.includes('unknown') ? 'unknown' : parts.length === 1 ? (parts[0] ?? 'unknown') : parts.map((part) => (part.includes('|') ? `(${part})` : part)).join(' & ');
  }
  const types = Array.isArray(schema.type) ? schema.type.filter((entry): entry is string => typeof entry === 'string') : typeof schema.type === 'string' ? [schema.type] : [];
  if (types.length === 0) {
    if (isObject(schema.properties) || schema.additionalProperties !== undefined) types.push('object');
    else if (schema.items !== undefined) types.push('array');
    else return 'unknown';
  }
  const one = (type: string): string => {
    switch (type) {
      case 'string':
        return 'string';
      case 'integer':
      case 'number':
        return 'number';
      case 'boolean':
        return 'boolean';
      case 'null':
        return 'null';
      case 'array':
        return Array.isArray(schema.prefixItems) ? `[${schema.prefixItems.map(next).join(', ')}]` : `${wrapForArray(next(schema.items))}[]`;
      case 'object':
        return objectType(schema, names, depth, indent);
      default:
        return 'unknown';
    }
  };
  return union(types.map(one));
}

function objectType(schema: Json, names: Map<string, string>, depth: number, indent: string): string {
  const inner = `${indent}  `;
  const properties = isObject(schema.properties) ? schema.properties : {};
  const required = new Set(Array.isArray(schema.required) ? schema.required.filter((name): name is string => typeof name === 'string') : []);
  const lines: string[] = [];
  for (const [name, property] of Object.entries(properties)) {
    const description = isObject(property) ? property.description : undefined;
    lines.push(`${doc(description, inner)}${inner}${key(name)}${required.has(name) ? '' : '?'}: ${typeOf(property, names, depth + 1, inner)};`);
  }
  const extra = schema.additionalProperties;
  if (extra !== undefined && extra !== false) lines.push(`${inner}[key: string]: ${extra === true ? 'unknown' : typeOf(extra, names, depth + 1, inner)};`);
  if (lines.length === 0) return extra === false ? 'Record<string, never>' : 'Record<string, unknown>';
  return `{\n${lines.join('\n')}\n${indent}}`;
}

/** A free type name: `base`, then `base2`, `base3`, ... */
function claim(base: string, taken: Set<string>): string {
  let name = base;
  for (let index = 2; taken.has(name); index += 1) name = `${base}${String(index)}`;
  taken.add(name);
  return name;
}

interface Operation {
  operationId?: string;
  summary?: string;
  parameters?: { name: string; in: string; required?: boolean; schema?: unknown; description?: string }[];
  requestBody?: { content?: Record<string, { schema?: unknown }> };
  responses?: Record<string, { content?: Record<string, { schema?: unknown }> }>;
}

const jsonSchemaOf = (content: Record<string, { schema?: unknown }> | undefined): unknown => {
  if (content === undefined) return undefined;
  const entry = Object.entries(content).find(([type]) => type === 'application/json' || type.endsWith('+json'));
  return entry?.[1].schema;
};

/**
 * TypeScript types for an app that calls this backend (T17.H4): one per collection (`Product` and `ProductInput`),
 * per content type (`ContentArticle`), and per operation the request body, query, path parameters and success
 * response (`GetOrdersResponse`), built from the same OpenAPI document as `/__docs/openapi.json`, so request and
 * response schemas from an imported API file are in it too.
 */
export function generateTypes(definition: Backend): string {
  const document = buildOpenApi(definition);
  const schemas = isObject(document.components) && isObject(document.components.schemas) ? document.components.schemas : {};
  const taken = new Set<string>();
  const names = new Map<string, string>();
  for (const name of Object.keys(schemas)) names.set(name, claim(pascal(name), taken));
  const out: string[] = [
    `// Generated by ${BRAND.product.name} from the backend "${definition.name.replaceAll('\n', ' ')}". Do not edit: generate it again after the backend changes.`,
    '/* eslint-disable */',
    '',
  ];
  const declare = (name: string, schema: unknown, description?: unknown): void => {
    const type = typeOf(schema, names, 0, '');
    out.push(`${doc(description, '')}export ${type.startsWith('{\n') && !hasTopLevelOperator(type) ? `interface ${name} ${type}` : `type ${name} = ${type};`}`, '');
  };
  for (const [component, schema] of Object.entries(schemas)) declare(names.get(component) ?? pascal(component), schema, isObject(schema) ? schema.description : undefined);
  const paths = isObject(document.paths) ? document.paths : {};
  for (const [path, item] of Object.entries(paths)) {
    if (!isObject(item)) continue;
    for (const method of METHODS) {
      const raw = item[method];
      if (!isObject(raw)) continue;
      const operation = raw as Operation;
      const base = pascal(operation.operationId ?? `${method} ${path}`);
      const about = `${method.toUpperCase()} ${path}${typeof operation.summary === 'string' && operation.summary !== '' ? `: ${operation.summary}` : ''}`;
      for (const place of ['path', 'query'] as const) {
        const parameters = (operation.parameters ?? []).filter((parameter) => parameter.in === place);
        if (parameters.length === 0) continue;
        declare(
          claim(`${base}${place === 'path' ? 'Params' : 'Query'}`, taken),
          { type: 'object', properties: Object.fromEntries(parameters.map((parameter) => [parameter.name, { ...(isObject(parameter.schema) ? parameter.schema : {}), ...(parameter.description === undefined ? {} : { description: parameter.description }) }])), required: parameters.filter((parameter) => parameter.required === true).map((parameter) => parameter.name) },
          `${place === 'path' ? 'Path parameters' : 'Query'} of ${about}`,
        );
      }
      const body = jsonSchemaOf(operation.requestBody?.content);
      if (body !== undefined) declare(claim(`${base}Request`, taken), body, `Request body of ${about}`);
      const success = Object.entries(operation.responses ?? {})
        .filter(([status]) => /^2\d\d$/.test(status))
        .sort(([a], [b]) => a.localeCompare(b))[0];
      const answer = jsonSchemaOf(success?.[1].content);
      if (success !== undefined && answer !== undefined) declare(claim(`${base}Response`, taken), answer, `${success[0]} response of ${about}`);
    }
  }
  return `${out.join('\n').trimEnd()}\n`;
}
