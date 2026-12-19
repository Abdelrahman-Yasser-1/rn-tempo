import { randomBytes } from 'node:crypto';

import type { AdminRoute } from './admin.ts';
import type { Engine } from './engine.ts';
import { Fake } from './fake.ts';
import { jsonReply, problemReply, readJson, type Reply } from './http.ts';
import type { Collection, Field } from './schema.ts';
import type { GenerateRowsResult } from './shared/admin-api.ts';
import { UniqueViolationError } from './store.ts';
import { validateRecord } from './values.ts';

/** The most rows one request makes. */
export const MAX_GENERATED_ROWS = 1000;
const SEED_PATTERN = /^[\w.:-]{1,64}$/;
const DAY = 86_400_000;

const capital = (text: string): string => text.replace(/^./, (first) => first.toUpperCase());

/** The value for one field, from its type and then its name ("email" gives an email). `undefined` leaves the field out. */
export function fakeValueFor(field: Field, fake: Fake, relationIds: readonly number[]): unknown {
  const name = field.name.toLowerCase();
  switch (field.type) {
    case 'boolean':
      return fake.boolean();
    case 'enum':
      return field.enumValues === undefined ? undefined : field.enumValues[fake.number(0, field.enumValues.length - 1)];
    case 'relation':
      return relationIds.length === 0 ? undefined : relationIds[fake.number(0, relationIds.length - 1)];
    case 'media':
      return undefined;
    case 'json':
      return {};
    case 'date':
      if (/birth|dob/.test(name)) return `${fake.birthDate()}T00:00:00.000Z`;
      return /future|due|expire|end|until|deadline|next/.test(name) ? fake.futureDate() : fake.pastDate();
    case 'number':
      if (/age$/.test(name)) return fake.number(18, 80);
      if (/rating|stars|score/.test(name)) return fake.number(1, 5);
      if (/price|amount|cost|total|salary|balance/.test(name)) return fake.number(100, 100_000) / 100;
      if (/qty|quantity|count|stock|views|likes/.test(name)) return fake.number(0, 500);
      if (/lat/.test(name)) return fake.number(-8_000, 8_000) / 100;
      if (/lng|lon/.test(name)) return fake.number(-18_000, 18_000) / 100;
      return fake.number(1, 1000);
    default:
      break;
  }
  if (/e-?mail/.test(name)) return fake.email();
  if (/phone|mobile|tel$|whatsapp/.test(name)) return fake.phone();
  if (/(name_?ar|arabic|namear)/.test(name)) return fake.nameAr();
  if (/first_?name|givenname/.test(name)) return fake.firstName();
  if (/last_?name|surname|family/.test(name)) return fake.lastName();
  if (/user_?name|handle|login/.test(name)) return `${fake.firstName().toLowerCase()}${String(fake.number(1, 999))}`;
  if (/^name$|fullname|full_name|customer|author|owner/.test(name)) return fake.name();
  if (/city|town/.test(name)) return fake.city();
  if (/address|street/.test(name)) return fake.address();
  if (/avatar|photo|picture|thumbnail|image|logo|cover|banner/.test(name)) return fake.image();
  if (/uuid|guid/.test(name)) return fake.uuid();
  if (/url|link|website|site/.test(name)) return `https://example.com/${fake.word()}-${fake.word()}`;
  if (/title|subject|headline|label/.test(name)) return capital(fake.words(3));
  if (/description|body|bio|about|content|summary|text|note|comment|message|review/.test(name)) return fake.paragraph();
  return fake.word();
}

/** Makes a repeated value different: a string gets a number (an email keeps its address ending), a number goes up. */
function uniquely(value: unknown, round: number): unknown {
  if (typeof value === 'number') return value + round;
  if (typeof value !== 'string') return value;
  const at = value.indexOf('@');
  return at > 0 ? `${value.slice(0, at)}${String(round)}${value.slice(at)}` : `${value}-${String(round)}`;
}

/** The body of `POST /content/tables/:table/generate`: `count` (1 to 1000) and an optional `seed`. */
function parseRequest(value: unknown): { count: number; seed: string } | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'Send { "count": 10 } and, to repeat a result, a "seed".';
  const { count, seed } = value as Record<string, unknown>;
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > MAX_GENERATED_ROWS) return `count must be a whole number from 1 to ${String(MAX_GENERATED_ROWS)}.`;
  if (seed !== undefined && (typeof seed !== 'string' || !SEED_PATTERN.test(seed))) return 'seed must be 1 to 64 letters, digits, ".", ":", "_" or "-".';
  return { count, seed: seed ?? randomBytes(4).toString('hex') };
}

/**
 * "Generate N rows" (T17.M21): fills a table with made-up rows by field type and name. The same seed gives the same
 * rows (dates count from the start of today). Every row passes the table's own validation; a field that cannot be
 * made (a media field) is left out, so a required one answers 400.
 */
export function adminGenerateRoutes(engine: Engine, errorReply: (error: unknown) => Reply): AdminRoute[] {
  return [
    {
      method: 'POST',
      pattern: '/content/tables/:table/generate',
      handler: (ctx, params) => {
        const collection: Collection | undefined = engine.definition.collections.find((candidate) => candidate.name === params.table);
        if (collection === undefined) return problemReply(404, { detail: `No table "${params.table ?? ''}".` });
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        const request = parseRequest(parsed.value);
        if (typeof request === 'string') return problemReply(400, { detail: request });
        const today = Math.floor(Date.now() / DAY) * DAY;
        const fake = new Fake(`${collection.name}:${request.seed}`, { now: () => new Date(today), prefix: engine.publicPrefix });
        const relations = new Map<string, number[]>();
        for (const field of collection.fields) {
          if (field.type === 'relation' && field.relationTo !== undefined) relations.set(field.name, engine.store.list(field.relationTo, {}).rows.map((row) => Number(row.id)));
        }
        const ids: number[] = [];
        try {
          for (let index = 0; index < request.count; index += 1) {
            const values: Record<string, unknown> = {};
            for (const field of collection.fields) {
              const made = fakeValueFor(field, fake, relations.get(field.name) ?? []);
              if (made !== undefined) values[field.name] = made;
            }
            for (let round = 0; ; round += 1) {
              const attempt = round === 0 ? values : Object.fromEntries(Object.entries(values).map(([name, value]) => [name, collection.fields.find((field) => field.name === name)?.unique === true ? uniquely(value, round) : value]));
              const checked = validateRecord(collection, attempt, { mode: 'create', unknownFields: 'reject', exists: (name, rowId) => engine.store.has(name, rowId) });
              if (checked.issues.length > 0) return problemReply(400, { detail: `${checked.issues[0]?.path ?? 'body'}: ${checked.issues[0]?.message ?? 'Invalid.'}`, errors: checked.issues });
              try {
                ids.push(engine.store.insert(collection.name, checked.values).id);
                break;
              } catch (error) {
                if (!(error instanceof UniqueViolationError) || round >= 50) throw error;
              }
            }
          }
        } catch (error) {
          return errorReply(error);
        }
        return jsonReply(201, { created: ids.length, seed: request.seed, ids } satisfies GenerateRowsResult);
      },
    },
  ];
}
