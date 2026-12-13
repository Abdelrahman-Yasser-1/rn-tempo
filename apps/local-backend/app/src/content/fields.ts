import type { CollectionDef, Definition, EndpointDef, FieldDef, FieldType } from '../api/types';

/**
 * Who may read or write a field (D4), in the words of the design. The engine decides access per endpoint, so these are
 * the levels its endpoints give: open (`auth: none`), signed in (`bearer`), or only the owner's records (`bearer` with
 * an `ownerField`). It has no admin role for app users, so "Admins only" is left out.
 */
export const ACCESS = ['anyone', 'signedIn', 'owner', 'nobody'] as const;
export type Access = (typeof ACCESS)[number];
export const ACCESS_WORDS: Record<Access, string> = { anyone: 'Anyone', signedIn: 'Signed-in users', owner: 'The owner', nobody: 'Nobody' };
/** Wider first: a lower number lets more callers in. */
const rank = (access: Access): number => ACCESS.indexOf(access);
const widest = (levels: readonly Access[]): Access => levels.reduce<Access>((best, level) => (rank(level) < rank(best) ? level : best), 'nobody');

export const TYPE_WORDS: Record<FieldType, string> = {
  string: 'Text',
  number: 'Number',
  boolean: 'Yes or no',
  date: 'Date',
  enum: 'One of a list',
  json: 'JSON',
  relation: 'Link to another table',
  media: 'Media file',
};

/** The type as the fields sheet shows it, with the detail the design adds (`relation → users`, `enum · 4 values`). */
export function fieldTypeText(field: FieldDef): string {
  const detail =
    field.type === 'relation' ? `Link → ${field.relationTo ?? '?'}` : field.type === 'enum' ? `One of a list · ${String(field.enumValues?.length ?? 0)} ${field.enumValues?.length === 1 ? 'value' : 'values'}` : TYPE_WORDS[field.type];
  return field.unique === true ? `${detail} · every value different` : detail;
}

type CrudEndpoint = Extract<EndpointDef, { type: 'crud' }>;

/** The table's `crud` endpoints: the only ones whose access the engine applies to its fields. */
export function tableEndpoints(definition: Definition | undefined, table: string): CrudEndpoint[] {
  return (definition?.endpoints ?? []).filter((endpoint): endpoint is CrudEndpoint => endpoint.type === 'crud' && endpoint.collection === table);
}

/** Who an endpoint lets in. */
export function endpointAccess(endpoint: CrudEndpoint): Access {
  if (endpoint.auth !== 'bearer') return 'anyone';
  return endpoint.ownerField === undefined ? 'signedIn' : 'owner';
}

export interface FieldAccess {
  /** Who sees the field in a response: the widest endpoint that does not hide it. */
  read: Access;
  /** The read levels the endpoints allow for this field, widest first, always ending with Nobody. */
  readChoices: Access[];
  /** Who can set the field: the widest create or update endpoint. The owner field is set to the caller instead. */
  write: Access;
}

export interface TableAccess {
  /** The owner fields the table's endpoints use. */
  ownerFields: string[];
  /** The access of `id`: every response shows it, and nobody writes it. */
  id: FieldAccess;
  fields: Map<string, FieldAccess>;
  /** False when no endpoint serves the table, so no app reads or writes it. */
  served: boolean;
}

/** Read and write for every field of a table, from its endpoints. */
export function tableAccess(definition: Definition | undefined, table: CollectionDef): TableAccess {
  const endpoints = tableEndpoints(definition, table.name);
  const levels = [...new Set(endpoints.map(endpointAccess))].sort((a, b) => rank(a) - rank(b));
  const readChoices = [...levels, 'nobody' as const];
  const writers = endpoints.filter((endpoint) => endpoint.action === 'create' || endpoint.action === 'update');
  const fields = new Map<string, FieldAccess>();
  for (const field of table.fields) {
    const shows = endpoints.filter((endpoint) => !(endpoint.hiddenFields ?? []).includes(field.name));
    const sets = writers.filter((endpoint) => endpoint.ownerField !== field.name);
    fields.set(field.name, { read: widest(shows.map(endpointAccess)), readChoices, write: widest(sets.map(endpointAccess)) });
  }
  return {
    ownerFields: [...new Set(endpoints.flatMap((endpoint) => (endpoint.ownerField === undefined ? [] : [endpoint.ownerField])))],
    id: { read: widest(endpoints.map(endpointAccess)), readChoices: [], write: 'nobody' },
    fields,
    served: endpoints.length > 0,
  };
}

/** Each endpoint's hidden fields, by endpoint id: what Undo puts back. */
export type HiddenByEndpoint = Record<string, string[]>;

export function hiddenOf(definition: Definition, table: string): HiddenByEndpoint {
  return Object.fromEntries(tableEndpoints(definition, table).map((endpoint) => [endpoint.id, [...(endpoint.hiddenFields ?? [])]]));
}

/** The definition with each endpoint's hidden fields replaced by `hidden` (endpoints it does not name stay). */
export function withHidden(definition: Definition, hidden: HiddenByEndpoint): Definition {
  return {
    ...definition,
    endpoints: (definition.endpoints ?? []).map((endpoint) => {
      const next = hidden[endpoint.id];
      return endpoint.type === 'crud' && next !== undefined ? { ...endpoint, hiddenFields: next } : endpoint;
    }),
  };
}

/**
 * The hidden fields that make `field` readable by `level`: it is hidden on every endpoint wider than `level` and
 * shown on the others. Nobody hides it everywhere, which also keeps it out of GraphQL and realtime events.
 */
export function hiddenForRead(definition: Definition, table: string, field: string, level: Access): HiddenByEndpoint {
  return Object.fromEntries(
    tableEndpoints(definition, table).map((endpoint) => {
      const rest = (endpoint.hiddenFields ?? []).filter((name) => name !== field);
      const hide = level === 'nobody' || rank(endpointAccess(endpoint)) < rank(level);
      return [endpoint.id, hide ? [...rest, field] : rest];
    }),
  );
}

/** The definition with one field of a table moved up (`-1`) or down (`1`). Order only; no data changes. */
export function withFieldMoved(definition: Definition, table: string, field: string, step: -1 | 1): Definition {
  return {
    ...definition,
    collections: (definition.collections ?? []).map((collection) => {
      if (collection.name !== table) return collection;
      const fields = [...collection.fields];
      const from = fields.findIndex((item) => item.name === field);
      const to = from + step;
      const moved = fields[from];
      if (from < 0 || to < 0 || to >= fields.length || moved === undefined) return collection;
      fields.splice(from, 1);
      fields.splice(to, 0, moved);
      return { ...collection, fields };
    }),
  };
}

/** The add and change form of one field. */
export interface FieldDraft {
  name: string;
  type: FieldType;
  required: boolean;
  unique: boolean;
  enumValues: string;
  relationTo: string;
}

export const draftOf = (field?: FieldDef): FieldDraft => ({
  name: field?.name ?? '',
  type: field?.type ?? 'string',
  required: field?.required ?? false,
  unique: field?.unique ?? false,
  enumValues: (field?.enumValues ?? []).join(', '),
  relationTo: field?.relationTo ?? '',
});

/** The field to send. A default the definition already has is kept, since this form does not edit it. */
export function fieldFrom(draft: FieldDraft, original?: FieldDef): FieldDef {
  return {
    ...(original?.default === undefined ? {} : { default: original.default }),
    name: draft.name.trim(),
    type: draft.type,
    ...(draft.required ? { required: true } : {}),
    ...(draft.unique ? { unique: true } : {}),
    ...(draft.type === 'enum' ? { enumValues: draft.enumValues.split(',').map((item) => item.trim()).filter(Boolean) } : {}),
    ...(draft.type === 'relation' ? { relationTo: draft.relationTo } : {}),
  };
}
