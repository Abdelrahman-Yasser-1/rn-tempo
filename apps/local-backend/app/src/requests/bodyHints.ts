import type { RunnerBodySchema } from '../api/admin-api.gen';

import { parseJsonBody } from './body';

type Schema = Record<string, unknown>;

const isObject = (value: unknown): value is Schema =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** One field of the body an endpoint expects. */
export interface BodyField {
  name: string;
  /** Its type in words, like `string`, `integer`, `one of open, done` or `list of string`. */
  type: string;
  required: boolean;
  description?: string;
}

function typeOf(schema: unknown): string {
  if (!isObject(schema)) return 'any';
  if (Array.isArray(schema.enum) && schema.enum.length > 0)
    return `one of ${schema.enum.map((item) => String(item)).join(', ')}`;
  const type = Array.isArray(schema.type)
    ? schema.type.filter((item) => item !== 'null').join(' or ')
    : typeof schema.type === 'string'
      ? schema.type
      : undefined;
  if (type === 'array') return `list of ${typeOf(schema.items)}`;
  if (type === 'string' && typeof schema.format === 'string') return `string (${schema.format})`;
  if (type !== undefined && type !== '') return type;
  if (Array.isArray(schema.oneOf) || Array.isArray(schema.anyOf)) return 'one of several shapes';
  return 'any';
}

/** The top-level fields of an object body, required ones first. Empty when the body isn't an object. */
export function bodyFields(schema: unknown): BodyField[] {
  if (!isObject(schema) || !isObject(schema.properties)) return [];
  const required = Array.isArray(schema.required)
    ? schema.required.filter((item): item is string => typeof item === 'string')
    : [];
  return Object.entries(schema.properties)
    .map(([name, field]) => ({
      name,
      type: typeOf(field),
      required: required.includes(name),
      ...(isObject(field) && typeof field.description === 'string'
        ? { description: field.description }
        : {}),
    }))
    .sort((a, b) => Number(b.required) - Number(a.required));
}

/** What the typed body misses or adds, by name: required fields it lacks, fields the endpoint doesn't take. */
export function bodyGaps(
  text: string,
  schema: unknown,
): { notObject: boolean; missing: string[]; extra: string[] } {
  const none = { notObject: false, missing: [], extra: [] };
  if (!isObject(schema) || text.trim() === '') return none;
  const value = parseJsonBody(text);
  if (value === undefined) return none;
  const wantsObject = schema.type === 'object' || isObject(schema.properties);
  if (!isObject(value)) return wantsObject ? { ...none, notObject: true } : none;
  const fields = bodyFields(schema);
  const missing = fields
    .filter((field) => field.required && !(field.name in value))
    .map((field) => field.name);
  const extra =
    schema.additionalProperties === false
      ? Object.keys(value).filter((name) => !fields.some((field) => field.name === name))
      : [];
  return { notObject: false, missing, extra };
}

function sample(schema: unknown): unknown {
  if (!isObject(schema)) return null;
  if (schema.default !== undefined) return schema.default;
  if (Array.isArray(schema.enum) && schema.enum.length > 0) return schema.enum[0];
  const types: unknown[] = Array.isArray(schema.type) ? schema.type : [schema.type];
  const type = types.find((item) => item !== 'null');
  if (type === 'string') return '';
  if (type === 'integer' || type === 'number') return 0;
  if (type === 'boolean') return false;
  if (type === 'array') return [];
  if (type === 'object' || isObject(schema.properties)) {
    return Object.fromEntries(
      bodyFields(schema).map((field) => [
        field.name,
        sample(isObject(schema.properties) ? schema.properties[field.name] : undefined),
      ]),
    );
  }
  return null;
}

/** A body to start from: the endpoint's example, or each field with an empty value of its type. */
export function starterBody(hint: RunnerBodySchema): string | undefined {
  const value =
    hint.example !== undefined
      ? hint.example
      : hint.schema === undefined
        ? undefined
        : sample(hint.schema);
  return value === undefined || value === null ? undefined : JSON.stringify(value, null, 2);
}
