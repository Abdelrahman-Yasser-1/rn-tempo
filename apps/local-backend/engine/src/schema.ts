import { z } from 'zod';

import { BRAND } from './brand.ts';
import { FORBIDDEN_HEADERS, MAX_DELAY_MS, MAX_TIMEOUT_MS } from './constants.ts';
import { isIdentifier } from './names.ts';
import { buildGraphqlModel, GraphqlSchemaError } from './graphql-schema.ts';
import { parseJsonPath } from './ws-rules.ts';
import { checkContentShape, isSlug, SLUG_HELP } from './content-values.ts';
import { containsBodyToken, isTemplateRef, TEMPLATE_NAME, WRAP_KEYWORDS } from './responses.ts';
import { BUILTIN_SCENARIOS } from './shared/scenarios.ts';
import { strictPatternProblem } from './strict-pattern.ts';
import { checkShape } from './values.ts';

const identifier = z
  .string()
  .refine(isIdentifier, { message: 'Use a name that starts with a lowercase letter and holds only letters, digits and "_" (at most 63 characters).' });

export const FIELD_TYPES = ['string', 'number', 'boolean', 'date', 'enum', 'json', 'relation', 'media'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const FieldSchema = z
  .strictObject({
    name: identifier,
    type: z.enum(FIELD_TYPES),
    required: z.boolean().default(false),
    unique: z.boolean().default(false),
    default: z.unknown().optional().meta({ description: 'Used when a create request leaves the field out.' }),
    enumValues: z.array(z.string()).min(1).optional().meta({ description: 'The allowed values of an `enum` field.' }),
    relationTo: identifier.optional().meta({ description: 'The collection a `relation` field points at (stores its id).' }),
  })
  .superRefine((field, ctx) => {
    if (field.name === 'id') ctx.addIssue({ code: 'custom', path: ['name'], message: '"id" is added to every collection; pick another name.' });
    if (field.default !== undefined && field.default !== null) {
      const problem = checkShape(field as Field, field.default);
      if (problem !== undefined) ctx.addIssue({ code: 'custom', path: ['default'], message: `The default is wrong: ${problem}` });
    }
    if (field.type === 'enum' && field.enumValues === undefined) {
      ctx.addIssue({ code: 'custom', path: ['enumValues'], message: 'An enum field needs enumValues.' });
    }
    if (field.type !== 'enum' && field.enumValues !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['enumValues'], message: 'enumValues only applies to an enum field.' });
    }
    if (field.type === 'relation' && field.relationTo === undefined) {
      ctx.addIssue({ code: 'custom', path: ['relationTo'], message: 'A relation field needs relationTo.' });
    }
    if (field.type !== 'relation' && field.relationTo !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['relationTo'], message: 'relationTo only applies to a relation field.' });
    }
  })
  .meta({ title: 'Field' });

const SeedSchema = z
  .union([z.string().min(1), z.array(z.record(z.string(), z.unknown()))])
  .meta({ description: 'Rows to insert when the collection is first created: a file name inside `seed/`, or the rows themselves.' });

export const CollectionSchema = z
  .strictObject({
    name: identifier,
    fields: z.array(FieldSchema).default([]),
    seed: SeedSchema.optional(),
  })
  .superRefine((collection, ctx) => {
    const seen = new Set<string>();
    collection.fields.forEach((field, index) => {
      const key = field.name.toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: 'custom', path: ['fields', index, 'name'], message: `Duplicate field "${field.name}" (names are not case sensitive).` });
      seen.add(key);
    });
  })
  .meta({ title: 'Collection' });

const delayMs = z.number().int().min(0).max(MAX_DELAY_MS);

const FixedLatency = z.strictObject({ fixedMs: delayMs.meta({ description: 'Wait exactly this long before answering.' }) });
const RangeLatency = z
  .strictObject({
    minMs: delayMs.meta({ description: 'The shortest wait.' }),
    maxMs: delayMs.meta({ description: 'The longest wait. A random value from `minMs` to `maxMs` is picked for each request.' }),
  })
  .refine((range) => range.minMs <= range.maxMs, { message: 'minMs must not be more than maxMs.', path: ['maxMs'] });
/** A wait before answering: a fixed time, or a random one inside a range. */
export const LatencySchema = z.union([FixedLatency, RangeLatency]).meta({ title: 'Latency', description: 'A fixed delay (`{ "fixedMs": 300 }`) or a random one (`{ "minMs": 100, "maxMs": 900 }`).' });
export type Latency = z.infer<typeof LatencySchema>;

export const NETWORK_PRESETS = ['instant', 'wifi', '4g', '3g-slow', 'timeout', 'custom'] as const;
export type NetworkPreset = (typeof NETWORK_PRESETS)[number];
const kbps = z.number().int().min(1).max(10_000_000);
/** How the connection behaves: a named profile (latency and throughput), with optional overrides. */
export const NetworkSchema = z
  .strictObject({
    preset: z.enum(NETWORK_PRESETS).meta({
      description:
        '`instant` (no delay), `wifi` (20 ms, 30 Mbps down), `4g` (60 ms, 9 Mbps down), `3g-slow` (400 ms, 500 kbps), `timeout` (holds the answer, then closes the connection) or `custom` (only the numbers below).',
    }),
    downloadKbps: kbps.optional().meta({ description: 'Response speed in kilobits per second. Replaces the preset\'s own.' }),
    uploadKbps: kbps.optional().meta({ description: 'Request body speed in kilobits per second. Replaces the preset\'s own.' }),
    timeoutMs: z.number().int().min(1).max(MAX_TIMEOUT_MS).optional().meta({ description: 'How long the `timeout` preset holds the request before closing the connection (default 30000).' }),
  })
  .meta({ title: 'Network' });
export type Network = z.infer<typeof NetworkSchema>;

const headerRecord = z.record(z.string(), z.string());

export const ResponseTemplateSchema = z
  .strictObject({
    status: z.number().int().min(100).max(599).optional().meta({ description: 'The status when the endpoint or scenario that uses the template does not set its own.' }),
    headers: headerRecord.optional(),
    body: z.unknown().optional().meta({ description: 'The JSON body. `{{with.name}}` is filled from the `with` of the reference; the other placeholders work too.' }),
  })
  .meta({ title: 'ResponseTemplate', description: 'A reusable response. Use it as a body: `{ "template": "name", "with": { ... } }`.' });

export const ResponsesSchema = z
  .strictObject({
    success: z.unknown().optional().meta({
      description: 'The wrapper of every success answer, for example `{ "success": true, "data": "{{body}}", "message": null }`. The string `"{{body}}"` (the whole string) is replaced by the endpoint\'s body.',
    }),
    error: z
      .strictObject({
        format: z.enum(['problem', 'dummyjson', 'custom']).default('problem').meta({ description: '`problem`: RFC 9457 problem+json. `dummyjson`: `{ "message": "..." }`. `custom`: your own `template`.' }),
        template: z.unknown().optional().meta({ description: 'For `custom`: the error body. `{{status}}`, `{{message}}` and `{{errors}}` are filled in.' }),
      })
      .optional(),
    headers: headerRecord.optional().meta({ description: 'Headers added to every answer of every endpoint.' }),
  })
  .meta({ title: 'Responses', description: 'The shared shape of the backend\'s answers.' });
export type Responses = z.infer<typeof ResponsesSchema>;
export type ResponseTemplate = z.infer<typeof ResponseTemplateSchema>;

const isPattern = (source: string): boolean => {
  try {
    new RegExp(source, 'u');
    return true;
  } catch {
    return false;
  }
};

export const SCENARIO_CONDITION_PARTS = ['query', 'header', 'body', 'param'] as const;
export const SCENARIO_CONDITION_TESTS = ['equals', 'contains', 'present', 'missing', 'matches'] as const;

export const ScenarioConditionSchema = z
  .strictObject({
    part: z.enum(SCENARIO_CONDITION_PARTS).meta({ description: 'The part of the request to read: a query parameter, a header, the JSON body or a path parameter.' }),
    name: z.string().min(1).max(200).meta({ description: 'The parameter or header name (header names ignore case), or a JSON path into the body such as `$.user.id`.' }),
    test: z.enum(SCENARIO_CONDITION_TESTS).meta({ description: '`equals`, `contains` and `matches` (a strict regular expression: at most 200 characters, no back-references or lookarounds, no repeated group that repeats or has alternatives inside, at most two unbounded repeats) compare text; `present` and `missing` only check that the value is there.' }),
    value: z.string().max(2000).optional().meta({ description: 'The text to compare with. Needed by `equals`, `contains` and `matches`.' }),
  })
  .superRefine((condition, ctx) => {
    if (condition.part === 'body' && parseJsonPath(condition.name) === undefined) {
      ctx.addIssue({ code: 'custom', path: ['name'], message: `"${condition.name}" is not a JSON path. Use a path like $.user.id, $.items[0].id or $['a b'].` });
    }
    const needsValue = condition.test === 'equals' || condition.test === 'contains' || condition.test === 'matches';
    if (needsValue && condition.value === undefined) {
      ctx.addIssue({ code: 'custom', path: ['value'], message: `The "${condition.test}" test needs a value to compare with.` });
    }
    if (condition.test === 'matches' && condition.value !== undefined) {
      const problem = isPattern(condition.value) ? strictPatternProblem(condition.value) : `"${condition.value}" is not a valid regular expression.`;
      if (problem !== undefined) ctx.addIssue({ code: 'custom', path: ['value'], message: problem });
    }
  })
  .meta({ title: 'ScenarioCondition', description: 'One test on the request. A scenario with `when` is picked when all of its conditions match.' });

/** The longest run a scenario's `then.after` can count. */
export const MAX_SCENARIO_RUN = 10_000;

export const ScenarioThenSchema = z
  .strictObject({
    scenario: z.string().min(1).max(200).optional().meta({ description: 'The scenario that answers next: one of this endpoint\'s scenarios or a built-in. Leave it out for the normal response.' }),
    after: z.number().int().min(1).max(MAX_SCENARIO_RUN).optional().meta({ description: 'Hand over once this scenario has answered this many requests in a row.' }),
    when: z.array(ScenarioConditionSchema).min(1).max(20).optional().meta({ description: 'Hand over after the first request that matches every condition. That request still gets this scenario.' }),
  })
  .superRefine((then, ctx) => {
    if ((then.after === undefined) === (then.when === undefined)) ctx.addIssue({ code: 'custom', path: [], message: 'A hand-over needs exactly one of "after" or "when".' });
  })
  .meta({
    title: 'ScenarioThen',
    description:
      'Where this scenario hands over, for stateful flows such as "fail twice, then succeed". The next scenario wins over a forced one and over `when` matches until the scenario is forced or cleared with the admin API, a test kit session starts again, or the definition changes.',
  });

export const ScenarioSchema = z
  .strictObject({
    when: z
      .array(ScenarioConditionSchema)
      .max(20)
      .optional()
      .meta({
        description:
          'Pick this scenario when every condition matches the request. The x-tempo-scenario header and a scenario forced with the admin API come first; then the first scenario, in definition order, whose conditions all match. Without conditions a scenario is never picked by itself.',
      }),
    status: z.number().int().min(100).max(599).optional(),
    delayMs: z.number().int().min(0).max(MAX_DELAY_MS).optional().meta({ description: 'Wait this long before answering. It wins over every other delay setting.' }),
    body: z.unknown().optional().meta({ description: 'Sent as the JSON body instead of the normal response.' }),
    headers: z.record(z.string(), z.string()).optional(),
    description: z.string().max(500).optional().meta({ description: 'What the response is (from an imported API file).' }),
    schema: z.record(z.string(), z.unknown()).optional().meta({ description: 'JSON Schema of this response body (from an imported API file). Documentation only.' }),
    then: ScenarioThenSchema.optional(),
  })
  .meta({ title: 'Scenario', description: 'A canned response, picked with the x-tempo-scenario header, the admin API or its `when` conditions.' });

export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

export const CRUD_ACTIONS = ['list', 'get', 'create', 'update', 'delete'] as const;
export type CrudAction = (typeof CRUD_ACTIONS)[number];

const EndpointPath = z
  .string()
  .regex(/^\/[^\s?#]*$/, 'A path starts with "/" and has no spaces, "?" or "#".')
  .refine((path) => !(path.split('/').find((part) => part !== '') ?? '').startsWith('__'), { message: 'Paths starting with "/__" are reserved for the engine.' })
  .refine((path) => !path.includes('//'), { message: 'A path may not contain "//".' })
  .refine((path) => !path.split('/').includes('..'), { message: 'A path may not contain "..".' })
  .meta({ description: 'Express-style path with `:param` segments, for example `/products/:id`.' });

const rate = z.number().min(0).max(1);
export const FaultsSchema = z
  .strictObject({
    rateLimit: z
      .strictObject({
        requests: z.number().int().min(1).max(1_000_000),
        perSeconds: z.number().int().min(1).max(86_400),
        key: z.enum(['ip', 'user', 'global']).default('ip').meta({ description: 'Who is counted: each client address, each signed-in user (or address), or everybody together.' }),
      })
      .nullable()
      .optional()
      .meta({ description: 'More than `requests` in `perSeconds` answers 429 with `Retry-After` and `RateLimit-*` headers. `null` turns an inherited limit off.' }),
    failureRate: rate.optional().meta({ description: 'The share of requests (0 to 1) that fail with `failureStatus` before reaching the endpoint.' }),
    failureStatus: z.number().int().min(400).max(599).optional().meta({ description: 'The status of a simulated failure (default 500).' }),
    failureBody: z.unknown().optional().meta({ description: 'The JSON body of a simulated failure (default a problem document).' }),
    dropRate: rate.optional().meta({ description: 'The share of requests whose connection is destroyed in the middle of the answer.' }),
    offline: z.boolean().optional().meta({ description: 'Close every connection at once, as if the network were gone.' }),
    slowUpload: kbps.optional().meta({ description: 'Read request bodies at this many kilobits per second.' }),
    slowDownload: kbps.optional().meta({ description: 'Send responses at this many kilobits per second.' }),
  })
  .meta({
    title: 'Faults',
    description: 'Simulated trouble. Random choices are seeded by the request number, so a run repeats. In test mode they are off unless a request sends `x-tempo-test-faults: 1`.',
  });
export type Faults = z.infer<typeof FaultsSchema>;

const CORS_ORIGIN = /^https?:\/\/[A-Za-z0-9.[\]:-]+(?::\*)?$/;
const HEADER_TOKEN = /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,100}$/;
export const CorsSchema = z
  .strictObject({
    origins: z.union([z.literal('*'), z.array(z.string().regex(CORS_ORIGIN, 'An origin looks like "https://app.example.com" (no path).')).min(1).max(100)]).default('*'),
    methods: z.array(z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'])).min(1).default(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']),
    headers: z.array(z.string().regex(HEADER_TOKEN)).max(50).optional().meta({ description: 'Request headers a page may send. Default: the usual ones and the `x-tempo-*` headers.' }),
    exposeHeaders: z.array(z.string().regex(HEADER_TOKEN)).max(50).optional().meta({ description: 'Response headers a page may read. Default: `Retry-After` and the `RateLimit` headers.' }),
    credentials: z.boolean().default(false).meta({ description: 'Allow cookies. Needs a list of origins: `*` with credentials is refused.' }),
    maxAge: z.number().int().min(0).max(86_400).default(600).meta({ description: 'Seconds a browser may cache a preflight answer.' }),
  })
  .superRefine((cors, ctx) => {
    if (cors.credentials && cors.origins === '*') ctx.addIssue({ code: 'custom', path: ['origins'], message: 'Credentials cannot be allowed for every origin ("*"). List the origins.' });
  })
  .meta({ title: 'Cors', description: 'Cross-origin rules of the public API, with preflight handling. Without it no CORS headers are sent (a browser app on another origin is blocked).' });
export type Cors = z.infer<typeof CorsSchema>;

export const OAUTH_PROVIDERS = ['google', 'apple', 'github', 'generic'] as const;
const OAUTH_CLIENT_ID = /^[A-Za-z0-9][A-Za-z0-9._~-]{0,99}$/;
export const OauthClientSchema = z.strictObject({
  clientId: z.string().regex(OAUTH_CLIENT_ID, 'A client id is letters, digits and "._~-" (at most 100).'),
  name: z.string().max(100).optional(),
  redirectUris: z
    .array(
      z.string().max(2000).refine(
        (value) => {
          try {
            const url = new URL(value);
            return url.hash === '' && url.username === '' && url.password === '' && !value.includes('*');
          } catch {
            return false;
          }
        },
        { message: 'A redirect URI is an absolute URL (an app scheme such as "myapp://callback" is fine) with no fragment, user name or "*".' },
      ),
    )
    .min(1)
    .max(20)
    .meta({ description: 'The only addresses a code is sent to. The `redirect_uri` of a request must equal one of these exactly.' }),
});
export const OauthSchema = z
  .strictObject({
    enabled: z.boolean().default(false),
    provider: z.enum(OAUTH_PROVIDERS).default('google').meta({ description: 'Which service to look like: it picks the claim names of the ID token and `userinfo`.' }),
    clients: z.array(OauthClientSchema).max(50).default([]).meta({ description: 'Registered apps. A client secret, when one is made, is kept in `.data/secrets.json`.' }),
  })
  .superRefine((oauth, ctx) => {
    const seen = new Set<string>();
    oauth.clients.forEach((client, index) => {
      if (seen.has(client.clientId)) ctx.addIssue({ code: 'custom', path: ['clients', index, 'clientId'], message: `Duplicate client "${client.clientId}".` });
      seen.add(client.clientId);
    });
  })
  .meta({ title: 'Oauth', description: 'A mock OAuth 2.0 / OpenID Connect provider (authorization code with PKCE) that signs in the backend\'s app users.' });
export type Oauth = z.infer<typeof OauthSchema>;

export const ROTATIONS = ['matching', 'sequential', 'random'] as const;
export type Rotation = (typeof ROTATIONS)[number];

const common = {
  faults: FaultsSchema.optional().meta({ description: 'Faults for this endpoint. Each setting replaces the backend\'s.' }),
  id: z.string().min(1).max(200).meta({ description: 'Stable id, for example `get.products.:id`. Scenarios and stats use it.' }),
  method: z.enum(HTTP_METHODS),
  path: EndpointPath,
  aliases: z.array(EndpointPath).optional().meta({ description: 'Extra paths that serve the same endpoint, for example `/products/add`.' }),
  summary: z.string().optional(),
  tags: z.array(z.string()).optional(),
  auth: z.enum(['none', 'bearer']).default('none'),
  latency: z.union([LatencySchema, z.literal('inherit')]).optional().meta({ description: 'A delay for this endpoint, or `"inherit"` (the default) for the backend\'s `latency.default`.' }),
  network: z.union([NetworkSchema, z.literal('inherit')]).optional().meta({ description: 'A network profile for this endpoint, or `"inherit"` (the default) for the backend\'s `network`.' }),
  wrap: z.string().optional().meta({ description: '`"inherit"` (the default): the backend\'s success wrapper. `"none"`: no wrapper. Or the name of a response template whose body wraps this endpoint\'s body.' }),
  headers: headerRecord.optional().meta({ description: 'Headers added to every answer of this endpoint. They win over the backend\'s common headers.' }),
  scenarios: z.record(z.string(), ScenarioSchema).default({}),
  rotation: z.enum(ROTATIONS).optional().meta({
    description:
      'Which scenario answers when nothing picks one (no `x-tempo-scenario` header, no forced scenario). `"matching"` (the default): the first scenario whose `when` conditions match, else the normal response. `"sequential"`: the endpoint\'s own scenarios in definition order, one per request, back to the first after the last; it starts again when the backend restarts or after a reset. `"random"`: one of them at random (repeatable with a seed). Without scenarios it behaves as `"matching"`.',
  }),
  importedFrom: z.string().max(100).optional().meta({ description: 'Fingerprint of the endpoint as an API file import made it. A different fingerprint now means someone edited it.' }),
};

const CrudEndpoint = z.strictObject({
  ...common,
  type: z.literal('crud'),
  collection: identifier,
  action: z.enum(CRUD_ACTIONS),
  listShape: z.enum(['dummyjson', 'paged']).default('dummyjson').meta({
    description: '`dummyjson`: `{ <collection>: [...], total, skip, limit }`. `paged`: `{ items, total, page, pageSize }`.',
  }),
  defaultLimit: z.number().int().min(1).max(10_000).default(30),
  searchFields: z.array(identifier).optional().meta({ description: 'String fields the `q` parameter searches. Defaults to every string and enum field.' }),
  hiddenFields: z.array(identifier).default([]).meta({ description: 'Fields left out of every response of this endpoint.' }),
  unknownFields: z.enum(['reject', 'strip']).default('reject').meta({ description: 'What to do with request fields the collection does not define.' }),
  deleteMarkers: z.boolean().default(true).meta({ description: 'Add `isDeleted: true` and `deletedOn` to the deleted record, like dummyjson.' }),
  successStatus: z.number().int().min(200).max(299).optional().meta({ description: 'Defaults to 201 for create and 200 otherwise.' }),
  ownerField: identifier.optional().meta({
    description:
      'A number or relation field that holds the id of the signed-in app user. Needs `auth: "bearer"`. Lists show only the caller\'s rows, other rows answer 404, and a create sets the field to the caller.',
  }),
  media: z.enum(['id', 'url', 'object']).default('id').meta({
    description: 'How `media` fields appear in responses: the stored id, a download URL, or `{ id, url, name, mime, size }`.',
  }),
});

const JsonSchemaValue = z.record(z.string(), z.unknown());
export const RequestSchemas = z
  .strictObject({
    params: JsonSchemaValue.optional().meta({ description: 'JSON Schema of the path parameters.' }),
    query: JsonSchemaValue.optional().meta({ description: 'JSON Schema of the query string.' }),
    body: JsonSchemaValue.optional().meta({ description: 'JSON Schema of the JSON request body.' }),
    bodyRequired: z.boolean().optional().meta({ description: 'A request without a body is refused with 400.' }),
    headers: z
      .array(
        z.strictObject({
          name: z.string().min(1).max(200),
          required: z.boolean().default(false),
          example: z.string().max(2000).optional(),
        }),
      )
      .max(50)
      .optional()
      .meta({ description: 'The request headers the endpoint expects. They describe the request (Try it, the OpenAPI export). A required header that is missing is logged or refused, as `missingHeaders` says.' }),
    missingHeaders: z
      .enum(['inherit', 'log', 'reject'])
      .optional()
      .meta({ description: 'When a required header is missing. `inherit` (the default): the backend\'s `missingHeaders`. `log`: respond as usual and note the missing headers in the request log. `reject`: respond 400 with their names.' }),
    invalidRequests: z
      .enum(['inherit', 'log', 'reject'])
      .optional()
      .meta({ description: "When a request does not match `params`, `query` or `body`. `inherit` (the default): the backend's `invalidRequests`. `log`: respond as usual and note the wrong fields in the request log. `reject`: respond 400 with their names." }),
    example: z.unknown().optional().meta({ description: 'An example request body, used by Try it.' }),
  })
  .meta({ title: 'RequestSchemas', description: 'What a request must look like. A request that does not match is noted in the request log or answered 400, as `invalidRequests` says.' });

const StaticEndpoint = z.strictObject({
  ...common,
  type: z.literal('static'),
  request: RequestSchemas.optional(),
  status: z.number().int().min(100).max(599).default(200),
  headers: z.record(z.string(), z.string()).default({}),
  body: z.unknown().optional(),
});

export const AUTH_ACTIONS = ['login', 'refresh', 'me', 'logout', 'register', 'updateMe', 'forgotPassword', 'otpVerify', 'otpResend'] as const;
const AuthEndpoint = z.strictObject({
  ...common,
  type: z.literal('auth'),
  action: z.enum(AUTH_ACTIONS),
});
export const USER_ACTIONS = ['add', 'update', 'get'] as const;
const UsersEndpoint = z.strictObject({
  ...common,
  type: z.literal('users'),
  action: z.enum(USER_ACTIONS).meta({
    description: 'Maps C13 `POST /users/add`, `PUT /users/:id` and `GET /users/:id` onto the built-in app users. Only safe fields are read or shown; the password hash never is.',
  }),
});
const UploadEndpoint = z.strictObject({
  ...common,
  type: z.literal('upload'),
  maxBytes: z.number().int().positive().optional().meta({ description: 'Per-file limit. Defaults to `media.maxBytes`.' }),
  multiple: z.boolean().default(false).meta({ description: 'Accept several `file` parts in one multipart request (answers `{ files: [...] }`).' }),
});
const DownloadEndpoint = z.strictObject({ ...common, type: z.literal('download') });
export const HANDLER_FILE = /^handlers\/[A-Za-z0-9_][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*\.(?:js|mjs|cjs)$/;
const HandlerEndpoint = z.strictObject({
  ...common,
  type: z.literal('handler'),
  file: z.string().regex(HANDLER_FILE, 'A handler file looks like "handlers/name.js" (inside the handlers folder, no "..").').meta({
    description:
      'A JavaScript file in `handlers/` that exports `default async function (ctx)`. Handlers are TRUSTED CODE running in a worker thread with a timeout and a memory limit; this is not a security sandbox, so only open backends you trust.',
  }),
  timeoutMs: z.number().int().positive().max(30_000).default(5000).meta({ description: 'The worker is terminated after this long (default 5000, at most 30000); the answer is 504.' }),
});

/** An event pattern of an endpoint's `on` list: a name (`products.created`), a prefix (`products.*`) or `*`. */
export const EVENT_PATTERN = /^(?:\*|[A-Za-z][A-Za-z0-9_.:-]{0,63}\*?)$/;
const eventPatterns = z
  .array(z.string().regex(EVENT_PATTERN, 'An event is a name like "products.created", a prefix like "products.*" or "*".'))
  .max(50)
  .default([])
  .meta({ description: 'Data change events to forward to every connected client: `products.created`, `products.*`, `*`, or a custom event from `ctx.emit`.' });
const connectionLimit = (fallback: number, what: string) => z.number().int().min(1).max(10_000).default(fallback).meta({ description: what });

const SseMessage = z
  .strictObject({
    event: z.string().regex(/^[^\r\n]{1,100}$/, 'An event name is one line.').optional().meta({ description: 'The SSE `event:` name. Without one, clients get the default `message` event.' }),
    data: z.unknown().meta({ description: 'The message. Text is sent as is, anything else as JSON. `{{placeholders}}` are filled for every message (`{{seq}}` counts the messages of the connection).' }),
    delayMs: z.number().int().min(0).max(MAX_DELAY_MS).optional().meta({ description: 'Wait this long before sending (before each repeat). Test mode makes it 0.' }),
    repeat: z.number().int().min(1).max(100_000).optional().meta({ description: 'Send this message this many times (default 1).' }),
  })
  .meta({ title: 'SseMessage' });

const SseEndpoint = z.strictObject({
  ...common,
  type: z.literal('sse'),
  script: z.array(SseMessage).max(200).default([]).meta({ description: 'Messages sent, in order, to every client that connects (a client that resumes with `Last-Event-ID` gets what it missed instead).' }),
  on: eventPatterns,
  retryMs: z.number().int().min(0).max(600_000).default(3000).meta({ description: 'The `retry:` hint: how long a client waits before it reconnects.' }),
  heartbeatMs: z.number().int().min(0).max(300_000).default(15_000).meta({ description: 'A comment line this often keeps proxies from closing an idle stream. 0 turns it off.' }),
  idleTimeoutMs: z.number().int().min(0).max(86_400_000).default(1_800_000).meta({ description: 'Close a client that received no message (heartbeats do not count) for this long. 0 turns it off.' }),
  maxConnections: connectionLimit(100, 'The most clients connected at once; the next one gets 429.'),
  maxConnectionsPerIp: connectionLimit(10, 'The most clients one address may hold at once; the next one gets 429.'),
  bufferSize: z.number().int().min(0).max(1000).default(100).meta({ description: 'How many forwarded and broadcast messages are kept so a client can resume with `Last-Event-ID`.' }),
});

const WsRule = z
  .strictObject({
    match: z
      .strictObject({
        type: z.string().max(200).optional().meta({ description: 'The message is a JSON object whose `type` is this.' }),
        jsonPath: z.string().max(200).refine((path) => parseJsonPath(path) !== undefined, { message: 'Use a path like $.user.name, $.items[0].id or $[\'a b\'].' }).optional().meta({ description: 'A path into the JSON message. Alone, it matches when the value exists.' }),
        equals: z.unknown().optional().meta({ description: 'The value at `jsonPath` (or the whole message) equals this.' }),
        contains: z.string().max(1000).optional().meta({ description: 'The text contains this. Plain text: regular expressions are not supported, because a crafted one could freeze the server.' }),
        startsWith: z.string().max(1000).optional(),
        endsWith: z.string().max(1000).optional(),
      })
      .refine((match) => Object.keys(match).length > 0, { message: 'A rule needs at least one condition: type, jsonPath, equals, contains, startsWith or endsWith.' }),
    reply: z.unknown().meta({ description: 'What to send back. Text is sent as is, anything else as JSON. `{{message.x}}` reads a field of the message; `{{message}}` is the whole message.' }),
    delayMs: z.number().int().min(0).max(MAX_DELAY_MS).optional().meta({ description: 'Wait this long before replying. Test mode makes it 0.' }),
    broadcast: z.boolean().optional().meta({ description: 'Send the reply to every connected client, not only the sender.' }),
  })
  .meta({ title: 'WebSocketRule' });

const WebsocketEndpoint = z.strictObject({
  ...common,
  type: z.literal('websocket'),
  behavior: z.enum(['echo', 'rules']).default('echo').meta({ description: '`echo` sends every message back. `rules` answers with the first rule that matches (and says nothing when none does).' }),
  rules: z.array(WsRule).max(200).default([]),
  on: eventPatterns,
  onConnect: z.unknown().optional().meta({ description: 'A welcome message sent when a client connects. Text is sent as is, anything else as JSON; placeholders are filled.' }),
  subprotocols: z.array(z.string().regex(/^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,100}$/, 'A subprotocol is a token such as "chat.v1".')).max(20).default([]).meta({ description: 'The subprotocols the endpoint speaks. The first one a client offers is chosen. A client that sends a token as `["bearer", "<token>"]` is answered with `bearer`.' }),
  maxPayloadBytes: z.number().int().min(1).max(1_048_576).default(65_536).meta({ description: 'The largest message accepted; a client that sends more is closed with 1009.' }),
  maxConnections: connectionLimit(100, 'The most clients connected at once; the next one gets 429.'),
  maxConnectionsPerIp: connectionLimit(10, 'The most clients one address may hold at once; the next one gets 429.'),
  pingIntervalMs: z.number().int().min(0).max(300_000).default(30_000).meta({ description: 'A ping this often; a client that never answers the previous one is dropped. 0 turns it off.' }),
  maxBufferedBytes: z.number().int().min(1024).max(64 * 1024 * 1024).default(1_048_576).meta({ description: 'A client with more than this waiting to be sent is too slow and is closed with 1013.' }),
});

const GqlResolver = z
  .strictObject({
    collection: identifier.optional().meta({ description: 'Answer from this collection, with `action`.' }),
    action: z.enum(['list', 'get', 'create', 'update', 'delete']).optional(),
    static: z.unknown().optional().meta({ description: 'Answer with this value. `{{args.x}}` reads an argument of the field.' }),
    handler: z.string().regex(HANDLER_FILE, 'A handler file looks like "handlers/name.js".').optional().meta({ description: 'Answer with a handler file. It gets `ctx.req.body = { field, args, parent }` and returns the value.' }),
    event: z.string().regex(EVENT_PATTERN).optional().meta({ description: 'For a subscription field: stream the payloads of this event.' }),
  })
  .refine((resolver) => ['collection', 'static', 'handler', 'event'].filter((key) => key in resolver).length === 1, { message: 'A resolver names exactly one of collection, static, handler or event.' })
  .meta({ title: 'GraphqlResolver' });

const GraphqlEndpoint = z.strictObject({
  ...common,
  type: z.literal('graphql'),
  schema: z
    .strictObject({
      source: z.enum(['collections', 'sdl']).default('collections').meta({ description: '`collections`: types, queries, mutations and subscriptions generated from the collections. `sdl`: the schema in `sdl`.' }),
      sdl: z.string().max(200_000).optional().meta({ description: 'The schema. With `source: "collections"` it extends the generated one (`extend type Query { hello: String }`).' }),
      collections: z.array(identifier).optional().meta({ description: 'Only these collections are exposed (default: all).' }),
      hiddenFields: z.array(z.string().regex(/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/, 'Write collection.field.')).optional().meta({ description: 'Fields left out of the generated types, as `collection.field`. Fields a crud endpoint hides are left out too.' }),
    })
    .default({ source: 'collections' }),
  resolvers: z.record(z.string().regex(/^[_A-Za-z][_0-9A-Za-z]*\.[_A-Za-z][_0-9A-Za-z]*$/, 'Write Type.field, for example Query.hello.'), GqlResolver).default({}).meta({ description: 'What answers a field: `{ "Query.hello": { "static": "world" } }`.' }),
  maxDepth: z.number().int().min(1).max(50).default(10).meta({ description: 'The deepest nesting a query may have (introspection is not counted).' }),
  maxFields: z.number().int().min(1).max(10_000).default(200).meta({ description: 'The most fields a query may select, fragments counted every time they are used.' }),
  maxQueryBytes: z.number().int().min(100).max(1_000_000).default(20_000).meta({ description: 'The longest query text accepted (413 beyond).' }),
  introspection: z.boolean().default(true).meta({ description: 'Answer `__schema` and `__type` (on by default: this is a mock).' }),
  requireAuth: z.array(z.string().regex(/^(?:Query|Mutation|Subscription)\.[_A-Za-z][_0-9A-Za-z]*$/, 'Write Query.field, Mutation.field or Subscription.field.')).default([]).meta({ description: 'Operations that need a signed-in user even when the endpoint is open. `auth: "bearer"` protects every operation.' }),
  maxOperationsPerConnection: z.number().int().min(1).max(1000).default(20).meta({ description: 'Most operations a subscriptions connection runs at once.' }),
  initTimeoutMs: z.number().int().min(100).max(60_000).default(5000).meta({ description: 'A subscriptions connection that sends no connection_init within this time is closed with 4408.' }),
  maxConnections: connectionLimit(100, 'The most subscription connections at once; the next one gets 429.'),
  maxConnectionsPerIp: connectionLimit(10, 'The most subscription connections one address may hold at once.'),
  pingIntervalMs: z.number().int().min(0).max(300_000).default(30_000).meta({ description: 'A ping this often on subscription connections; one that never answers is dropped. 0 turns it off.' }),
  maxBufferedBytes: z.number().int().min(1024).max(64 * 1024 * 1024).default(1_048_576).meta({ description: 'A subscription client with more than this waiting is too slow and is closed with 1013.' }),
});

const WEBHOOK_ID = /^[a-z][a-z0-9_-]{0,62}$/;
const WEBHOOK_HEADER_NAME = /^[A-Za-z0-9-]{1,100}$/;

export const WebhookSchema = z
  .strictObject({
    id: z.string().regex(WEBHOOK_ID, 'A webhook id starts with a lowercase letter and holds lowercase letters, digits, "-" and "_".'),
    url: z.string().min(1).max(2000).meta({ description: 'Where the event is POSTed. https: on a team server; localhost is fine on a desktop or local web backend.' }),
    events: z.array(z.string().regex(EVENT_PATTERN, 'An event is a name like "products.created", a prefix like "products.*" or "*".')).min(1).max(50).meta({ description: 'Events that fire it: `products.created`, `products.*`, `*`, or a custom event from `ctx.emit`.' }),
    enabled: z.boolean().default(true),
    delayMs: z.number().int().min(0).max(MAX_DELAY_MS).optional().meta({ description: 'Wait this long after the event before the first attempt. Test mode makes it 0.' }),
    retries: z
      .strictObject({
        max: z.number().int().min(0).max(10).default(3).meta({ description: 'Retries after the first attempt (at most 10).' }),
        backoff: z.literal('exponential').default('exponential'),
        baseMs: z.number().int().min(10).max(60_000).default(1000).meta({ description: 'The first wait; each retry doubles it (with up to 20% jitter, at most 5 minutes).' }),
      })
      .default({ max: 3, backoff: 'exponential', baseMs: 1000 }),
    headers: z
      .record(z.string().regex(WEBHOOK_HEADER_NAME), z.string().max(2000).refine((value) => !/[\r\n]/.test(value), { message: 'A header value is one line.' }))
      .optional()
      .meta({ description: 'Extra headers. `x-tempo-*`, `host` and the framing headers cannot be set.' }),
    body: z.unknown().optional().meta({ description: 'A body template. `{{event.id}}`, `{{event.name}}`, `{{event.createdAt}}` and `{{event.data.<path>}}` are filled in. Without it the body is `{ id, event, createdAt, data }`.' }),
  })
  .superRefine((hook, ctx) => {
    for (const name of Object.keys(hook.headers ?? {})) {
      const lower = name.toLowerCase();
      if (lower.startsWith('x-tempo-') || lower === 'host' || FORBIDDEN_HEADERS.has(lower)) ctx.addIssue({ code: 'custom', path: ['headers', name], message: `The header "${name}" is set by the server.` });
    }
  })
  .meta({ title: 'Webhook', description: 'An outgoing call on events, signed with HMAC-SHA256.' });
export type Webhook = z.infer<typeof WebhookSchema>;

/** Largest body an inbox keeps (bigger answers 413). */
export const INBOX_MAX_BODY_BYTES = 1_048_576;
export const INBOX_MAX_ENTRIES = 500;
const InboxEndpoint = z.strictObject({
  ...common,
  type: z.literal('inbox'),
  method: z.enum([...HTTP_METHODS, 'ANY']).default('ANY').meta({ description: '`ANY` (the default) captures every method.' }),
  status: z.number().int().min(100).max(599).default(200).meta({ description: 'What the sender is answered.' }),
  headers: z.record(z.string(), z.string()).default({}),
  body: z.unknown().default({ received: true }).meta({ description: 'The JSON answer (default `{ "received": true }`). `{{placeholders}}` are filled.' }),
  keep: z.number().int().min(1).max(INBOX_MAX_ENTRIES).default(INBOX_MAX_ENTRIES).meta({ description: 'Requests kept (the oldest are dropped). At most 500; 1 MB each; a total size cap applies too.' }),
});

export const EndpointSchema = z.discriminatedUnion('type', [
  CrudEndpoint,
  StaticEndpoint,
  AuthEndpoint,
  UploadEndpoint,
  DownloadEndpoint,
  HandlerEndpoint,
  UsersEndpoint,
  SseEndpoint,
  WebsocketEndpoint,
  GraphqlEndpoint,
  InboxEndpoint,
]);

export const CONTENT_FIELD_TYPES = ['string', 'text', 'richText', 'number', 'boolean', 'date', 'enum', 'media', 'json', 'list'] as const;
export type ContentFieldType = (typeof CONTENT_FIELD_TYPES)[number];

/** A language code such as `en`, `ar` or `pt-BR`. */
export const LOCALE_PATTERN = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const locale = z.string().regex(LOCALE_PATTERN, 'A locale looks like "en", "ar" or "pt-BR".');

export const ContentFieldSchema = z
  .strictObject({
    name: identifier,
    type: z.enum(CONTENT_FIELD_TYPES).meta({
      description:
        '`string` (one line), `text` (long text), `richText` (Markdown text: stored as written, never HTML), `number`, `boolean`, `date` (ISO 8601), `enum`, `media` (a media id), `json`, `list` (a list of strings).',
    }),
    label: z.string().max(100).optional().meta({ description: 'The name shown in the app. Defaults to the field name.' }),
    required: z.boolean().default(false).meta({ description: 'Needed to publish (in the default locale). A draft may leave it empty.' }),
    default: z.unknown().optional().meta({ description: 'Put in existing entries when the field is added.' }),
    enumValues: z.array(z.string()).min(1).optional().meta({ description: 'The allowed values of an `enum` field.' }),
  })
  .superRefine((field, ctx) => {
    if (field.default !== undefined && field.default !== null) {
      const problem = checkContentShape(field as ContentField, field.default);
      if (problem !== undefined) ctx.addIssue({ code: 'custom', path: ['default'], message: `The default is wrong: ${problem}` });
    }
    if (field.type === 'enum' && field.enumValues === undefined) ctx.addIssue({ code: 'custom', path: ['enumValues'], message: 'An enum field needs enumValues.' });
    if (field.type !== 'enum' && field.enumValues !== undefined) ctx.addIssue({ code: 'custom', path: ['enumValues'], message: 'enumValues only applies to an enum field.' });
  })
  .meta({ title: 'ContentField' });

export const ContentSeedEntrySchema = z
  .strictObject({
    slug: z.string().optional(),
    status: z.enum(['draft', 'published']).default('published'),
    values: z.record(z.string(), z.record(z.string(), z.unknown())).meta({
      description: 'Per locale, the field values: `{ "en": { "title": "Hello" }, "ar": { "title": "..." } }`. A type that is not localized uses the default locale.',
    }),
  })
  .meta({ title: 'ContentSeedEntry' });

export const ContentTypeSchema = z
  .strictObject({
    name: identifier,
    label: z.string().max(100).optional().meta({ description: 'The name shown in the app. Defaults to the type name.' }),
    fields: z.array(ContentFieldSchema).default([]),
    localized: z.boolean().default(false).meta({ description: 'Entries hold one set of values per locale (a missing field falls back to the default locale).' }),
    singleton: z.boolean().optional().meta({ description: 'At most one entry; `GET <mount>/<type>` answers that one object.' }),
    seed: z.array(ContentSeedEntrySchema).optional().meta({ description: 'Entries to create when the type is first added.' }),
  })
  .superRefine((type, ctx) => {
    const seen = new Set<string>();
    type.fields.forEach((field, index) => {
      const key = field.name.toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: 'custom', path: ['fields', index, 'name'], message: `Duplicate field "${field.name}" (names are not case sensitive).` });
      seen.add(key);
    });
  })
  .meta({ title: 'ContentType' });

const ContentConfig = z.strictObject({
  mount: z
    .string()
    .regex(/^(\/[A-Za-z0-9._~-]+)+$/, 'A mount looks like "/content".')
    .refine((path) => !path.startsWith('/__'), { message: 'Paths starting with "/__" are reserved for the engine.' })
    .default('/content')
    .meta({ description: 'Where the public content API lives, after `basePath`: `GET <mount>/<type>`.' }),
  locales: z.array(locale).min(1).default(['en', 'ar']).meta({ description: 'The languages of localized content. The default matches the vendored template locale set, refreshed by hand.' }),
  defaultLocale: locale.default('en').meta({ description: 'The language a missing translation falls back to. It must be one of `locales`.' }),
});

const SeedUser = z.strictObject({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256).meta({ description: 'Hashed (scrypt) when the user is seeded; it is never stored as written.' }),
  email: z.string().max(254).optional(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  gender: z.string().optional(),
  image: z.string().optional(),
  extra: z.record(z.string(), z.unknown()).optional(),
});

const AuthConfig = z.strictObject({
  accessTtlMin: z.number().int().positive().max(525_600).default(30).meta({ description: 'Access token lifetime in minutes.' }),
  maxAccessTtlMin: z.number().int().positive().max(525_600).default(60).meta({ description: 'The longest access token a client can get, even when it asks for more with `expiresInMins`.' }),
  refreshTtlDays: z.number().int().positive().max(3650).default(30).meta({ description: 'Refresh token lifetime in days.' }),
  mode: z.enum(['bearer', 'cookie', 'both']).default('bearer').meta({ description: '`bearer`: tokens in the `Authorization` header (the default). `cookie`: login sets an HttpOnly session cookie (and the tokens are not in the answer). `both`: either works.' }),
  otpCode: z.string().min(1).max(32).default('123456').meta({ description: 'The one-time code `otpVerify` accepts.' }),
  otpResendSec: z.number().int().min(0).max(86_400).default(60).meta({ description: 'The `retryAfterSec` that `otpResend` answers.' }),
  seedUsers: z.array(SeedUser).default([]).meta({ description: 'App users created at start-up when their username does not exist yet (and was never seeded before).' }),
});

const pathSegments = (path: string): string[] => path.split('/').filter((part) => part !== '');

/** The wrapper holds `{{body}}`, a custom error has its template, and every `wrap` and `template` names a template that exists. */
function checkResponses(def: { responses?: Responses | undefined; responseTemplates: Record<string, ResponseTemplate>; endpoints: Endpoint[] }, ctx: z.RefinementCtx): void {
  const names = new Set(Object.keys(def.responseTemplates));
  const hasBody = (name: string): boolean => containsBodyToken(def.responseTemplates[name]?.body);
  if (def.responses?.success !== undefined && !containsBodyToken(def.responses.success)) {
    ctx.addIssue({ code: 'custom', path: ['responses', 'success'], message: 'The success wrapper needs a "{{body}}" (the whole string) where the endpoint\'s body goes.' });
  }
  if (def.responses?.error?.format === 'custom' && def.responses.error.template === undefined) {
    ctx.addIssue({ code: 'custom', path: ['responses', 'error', 'template'], message: 'A custom error format needs a template.' });
  }
  const missing = (name: string): string => `There is no response template named "${name}" (add it to responseTemplates).`;
  def.endpoints.forEach((endpoint, index) => {
    const at = (...rest: (string | number)[]): (string | number)[] => ['endpoints', index, ...rest];
    const wrap = endpoint.wrap;
    if (wrap !== undefined && !(WRAP_KEYWORDS as readonly string[]).includes(wrap)) {
      if (!names.has(wrap)) ctx.addIssue({ code: 'custom', path: at('wrap'), message: `wrap must be "inherit", "none" or the name of a response template. ${missing(wrap)}` });
      else if (!hasBody(wrap)) ctx.addIssue({ code: 'custom', path: at('wrap'), message: `The template "${wrap}" is used as a wrapper, so its body needs a "{{body}}".` });
    }
    const bodies: [(string | number)[], unknown][] = [];
    if (endpoint.type === 'static') bodies.push([at('body'), endpoint.body]);
    for (const [name, scenario] of Object.entries(endpoint.scenarios)) {
      bodies.push([at('scenarios', name, 'body'), scenario.body]);
      const next = scenario.then?.scenario;
      if (next !== undefined && !Object.hasOwn(endpoint.scenarios, next) && !Object.hasOwn(BUILTIN_SCENARIOS, next)) {
        ctx.addIssue({ code: 'custom', path: at('scenarios', name, 'then', 'scenario'), message: `There is no scenario named "${next}" on this endpoint or among the built-ins.` });
      }
    }
    for (const [path, body] of bodies) {
      if (isTemplateRef(body) && !names.has(body.template)) ctx.addIssue({ code: 'custom', path, message: missing(body.template) });
    }
  });
}

/** Locales, type names, seeds, and no endpoint under the content mount. */
function checkContent(def: { content: z.infer<typeof ContentConfig>; contentTypes: ContentType[]; endpoints: Endpoint[] }, ctx: z.RefinementCtx): void {
  const { locales, defaultLocale, mount } = def.content;
  const seenLocales = new Set<string>();
  locales.forEach((code, index) => {
    if (seenLocales.has(code)) ctx.addIssue({ code: 'custom', path: ['content', 'locales', index], message: `Duplicate locale "${code}".` });
    seenLocales.add(code);
  });
  if (!locales.includes(defaultLocale)) ctx.addIssue({ code: 'custom', path: ['content', 'defaultLocale'], message: `The default locale "${defaultLocale}" must be one of the locales.` });
  const names = new Set<string>();
  def.contentTypes.forEach((type, ti) => {
    const key = type.name.toLowerCase();
    if (names.has(key)) ctx.addIssue({ code: 'custom', path: ['contentTypes', ti, 'name'], message: `Duplicate content type "${type.name}" (names are not case sensitive).` });
    names.add(key);
    if (type.singleton === true && (type.seed?.length ?? 0) > 1) ctx.addIssue({ code: 'custom', path: ['contentTypes', ti, 'seed'], message: 'A singleton holds one entry: seed at most one.' });
    const slugs = new Set<string>();
    (type.seed ?? []).forEach((entry, ei) => {
      const at = (...rest: (string | number)[]): (string | number)[] => ['contentTypes', ti, 'seed', ei, ...rest];
      if (entry.slug !== undefined) {
        if (!isSlug(entry.slug)) ctx.addIssue({ code: 'custom', path: at('slug'), message: SLUG_HELP });
        if (slugs.has(entry.slug)) ctx.addIssue({ code: 'custom', path: at('slug'), message: `Duplicate slug "${entry.slug}".` });
        slugs.add(entry.slug);
      }
    });
  });
  if (def.contentTypes.length === 0) return;
  const mountParts = pathSegments(mount);
  def.endpoints.forEach((endpoint, index) => {
    for (const path of [endpoint.path, ...(endpoint.aliases ?? [])]) {
      const parts = pathSegments(path);
      if (mountParts.every((part, i) => parts[i] === part)) {
        ctx.addIssue({ code: 'custom', path: ['endpoints', index, 'path'], message: `${path} is inside the content mount "${mount}". Move the endpoint, or change content.mount.` });
      }
    }
  });
}

/** The kinds of file an import reads (T17.H5 added the collections, HAR and cURL). */
export const IMPORT_FORMATS = ['openapi-3.0', 'openapi-3.1', 'swagger-2.0', 'postman-2.0', 'postman-2.1', 'mockoon', 'insomnia-4', 'insomnia-5', 'bruno', 'har', 'curl'] as const;

export const ImportRecordSchema = z
  .strictObject({
    source: z.string().max(2000).meta({ description: 'The file name or URL the API file came from.' }),
    format: z.enum(IMPORT_FORMATS),
    importedAt: z.string(),
    hash: z.string().max(100).meta({ description: 'SHA-256 of the file text.' }),
  })
  .meta({ title: 'ImportRecord' });

/** Proxy mode (T17.H2): requests that no endpoint answers go on to a real API. */
export const ProxySchema = z
  .strictObject({
    target: z
      .string()
      .max(2000)
      .refine(
        (value) => {
          try {
            const url = new URL(value);
            return (url.protocol === 'http:' || url.protocol === 'https:') && url.username === '' && url.password === '' && url.search === '' && url.hash === '';
          } catch {
            return false;
          }
        },
        { message: 'The proxy target is an http: or https: URL like "https://api.example.com", without a user name, password, query or "#".' },
      )
      .meta({ description: 'The real API. The request\'s whole path and query are added to it: `https://api.example.com` gets `/api/v1/products?page=2` as `https://api.example.com/api/v1/products?page=2`.' }),
    enabled: z.boolean().default(true).meta({ description: 'Turn the proxy off without losing the target.' }),
    timeoutMs: z.number().int().min(1000).max(300_000).default(30_000).meta({ description: 'Give up on the real API after this many milliseconds and respond 504.' }),
    record: z.boolean().default(false).meta({ description: 'Keep each proxied response, so it can be turned into endpoints and scenarios (`POST /__admin/proxy/recordings/apply`). Kept in memory, up to 200.' }),
    acceptAnyCertificate: z
      .boolean()
      .default(false)
      .meta({ description: 'Accept a self-signed or untrusted TLS certificate from the target, for a server on this machine or network. Ignored on a team server.' }),
  })
  .meta({ description: 'Proxy mode: a request that no endpoint answers (no path, or no method on that path) is sent to `target`, and its response goes back to the app. Mocked routes keep their mocks.' });

export const BackendSchema = z
  .strictObject({
    $schema: z.string().optional(),
    name: z.string().min(1).max(100),
    port: z.number().int().min(1).max(65_535).default(8443),
    listenOnNetwork: z.boolean().default(true).meta({ description: 'Listen on 0.0.0.0 when true, or only 127.0.0.1 when false. Defaults to true for existing backends.' }),
    https: z.boolean().default(true),
    basePath: z
      .string()
      .regex(/^(\/[A-Za-z0-9._~-]+)*$/, 'A base path looks like "/api/v1".')
      .refine((path) => !path.startsWith('/__'), { message: 'Paths starting with "/__" are reserved for the engine.' })
      .optional()
      .meta({ description: 'Mounted in front of every endpoint path.' }),
    publicAccess: z
      .enum(['open', 'key'])
      .default('open')
      .meta({ description: '`open`: the public API answers anyone. `key`: every public request needs an `x-tempo-access-key` header with the local access key, or a key of scope `public` on a team server.' }),
    certsDir: z.string().optional().meta({ description: 'Folder with cert.pem and key.pem. Defaults to `.data/certs`.' }),
    latency: z
      .strictObject({ default: LatencySchema.optional().meta({ description: 'The delay of every endpoint that does not set its own.' }) })
      .optional()
      .meta({ description: 'Delays. A scenario\'s `delayMs` wins over an endpoint\'s `latency`, which wins over this.' }),
    network: NetworkSchema.optional().meta({ description: 'The connection profile of every endpoint that does not set its own.' }),
    responses: ResponsesSchema.optional(),
    responseTemplates: z.record(z.string().regex(TEMPLATE_NAME, 'A template name starts with a letter and holds letters, digits, "-" and "_" (at most 64 characters).'), ResponseTemplateSchema).default({}),
    faults: FaultsSchema.optional().meta({ description: 'Faults of every endpoint that does not set its own.' }),
    cors: CorsSchema.optional(),
    oauth: OauthSchema.optional(),
    missingHeaders: z
      .enum(['log', 'reject'])
      .optional()
      .meta({ description: 'When a request leaves out a header that its endpoint marks `required`, for every endpoint that does not set its own. `log` (the default): respond as usual and note the missing headers in the request log. `reject`: respond 400 with their names.' }),
    invalidRequests: z
      .enum(['log', 'reject'])
      .optional()
      .meta({ description: 'When a request does not match the `request` schemas of its endpoint, for every endpoint that does not set its own. `log` (the default): respond as usual and note the wrong fields in the request log. `reject`: respond 400 with their names.' }),
    testMode: z.boolean().default(false).meta({ description: 'Zero every delay, throttle and timeout (and fix `{{now}}` and the random values). A request can opt back in with `x-tempo-test-delays: 1`.' }),
    auth: AuthConfig.default(() => AuthConfig.parse({})),
    media: z.strictObject({ maxBytes: z.number().int().positive().default(104_857_600) }).default({ maxBytes: 104_857_600 }),
    collections: z.array(CollectionSchema).default([]),
    endpoints: z.array(EndpointSchema).default([]),
    content: ContentConfig.default(() => ContentConfig.parse({})),
    contentTypes: z.array(ContentTypeSchema).default([]),
    webhooks: z.array(WebhookSchema).default([]).meta({ description: 'Outgoing webhooks: signed calls to a URL when events happen.' }),
    proxy: ProxySchema.optional(),
    imports: z.array(ImportRecordSchema).default([]).meta({ description: 'API files imported into this backend, newest last.' }),
  })
  .superRefine((def, ctx) => {
    const collections = new Map<string, (typeof def.collections)[number]>();
    def.collections.forEach((collection, index) => {
      const key = collection.name.toLowerCase();
      if (collections.has(key)) ctx.addIssue({ code: 'custom', path: ['collections', index, 'name'], message: `Duplicate collection "${collection.name}" (names are not case sensitive).` });
      collections.set(key, collection);
    });
    const exact = new Map(def.collections.map((collection) => [collection.name, collection]));
    def.collections.forEach((collection, ci) => {
      collection.fields.forEach((field, fi) => {
        if (field.relationTo !== undefined && !exact.has(field.relationTo)) {
          ctx.addIssue({ code: 'custom', path: ['collections', ci, 'fields', fi, 'relationTo'], message: `Unknown collection "${field.relationTo}".` });
        }
      });
    });
    checkContent(def, ctx);
    const hookIds = new Set<string>();
    def.webhooks.forEach((hook, index) => {
      if (hookIds.has(hook.id)) ctx.addIssue({ code: 'custom', path: ['webhooks', index, 'id'], message: `Duplicate webhook id "${hook.id}".` });
      hookIds.add(hook.id);
    });
    checkResponses(def, ctx);
    const ids = new Set<string>();
    const routes = new Set<string>();
    def.endpoints.forEach((endpoint, index) => {
      const at = (key: string): (string | number)[] => ['endpoints', index, key];
      if (ids.has(endpoint.id)) ctx.addIssue({ code: 'custom', path: at('id'), message: `Duplicate endpoint id "${endpoint.id}".` });
      ids.add(endpoint.id);
      for (const path of [endpoint.path, ...(endpoint.aliases ?? [])]) {
        for (const method of endpoint.method === 'ANY' ? HTTP_METHODS : [endpoint.method]) {
          const key = `${method} ${path.replace(/:[A-Za-z0-9_]+/g, ':')}`;
          if (routes.has(key)) ctx.addIssue({ code: 'custom', path: at('path'), message: `Another endpoint already answers ${method} ${path}.` });
          routes.add(key);
        }
      }
      if (endpoint.type === 'users') {
        const needsUserId = endpoint.action !== 'add';
        if (needsUserId && endpoint.auth !== 'bearer') {
          ctx.addIssue({ code: 'custom', path: at('auth'), message: `A users "${endpoint.action}" endpoint needs auth: "bearer": it reads or edits a profile, so the caller must be signed in as that user.` });
        }
        const methods: Record<(typeof USER_ACTIONS)[number], HttpMethod[]> = { add: ['POST'], update: ['PUT', 'PATCH'], get: ['GET'] };
        if (!methods[endpoint.action].includes(endpoint.method)) ctx.addIssue({ code: 'custom', path: at('method'), message: `A users "${endpoint.action}" endpoint uses ${methods[endpoint.action].join(' or ')}.` });
        for (const path of [endpoint.path, ...(endpoint.aliases ?? [])]) {
          if (needsUserId !== path.split('/').includes(':id')) ctx.addIssue({ code: 'custom', path: at('path'), message: needsUserId ? 'This action needs an ":id" segment in the path.' : 'This action takes no ":id" segment.' });
        }
      }
      if (endpoint.type === 'download' && ![endpoint.path, ...(endpoint.aliases ?? [])].every((path) => path.split('/').includes(':id'))) {
        ctx.addIssue({ code: 'custom', path: at('path'), message: 'A download endpoint needs an ":id" segment, for example "/media/:id".' });
      }
      if (endpoint.type === 'graphql') {
        if (endpoint.method !== 'POST') ctx.addIssue({ code: 'custom', path: at('method'), message: 'A graphql endpoint uses POST.' });
        try {
          buildGraphqlModel(def, endpoint);
        } catch (error) {
          if (!(error instanceof GraphqlSchemaError)) throw error;
          ctx.addIssue({ code: 'custom', path: at('schema'), message: error.message });
        }
      }
      if (endpoint.type === 'websocket' && endpoint.method !== 'GET') ctx.addIssue({ code: 'custom', path: at('method'), message: 'A websocket endpoint uses GET (the upgrade request).' });
      if (endpoint.type === 'sse' && endpoint.method !== 'GET') ctx.addIssue({ code: 'custom', path: at('method'), message: 'An sse endpoint uses GET.' });
      if (endpoint.type === 'upload' && endpoint.method !== 'POST') ctx.addIssue({ code: 'custom', path: at('method'), message: 'An upload endpoint uses POST.' });
      if (endpoint.type === 'download' && endpoint.method !== 'GET') ctx.addIssue({ code: 'custom', path: at('method'), message: 'A download endpoint uses GET.' });
      if (endpoint.type !== 'crud') return;
      const collection = exact.get(endpoint.collection);
      if (collection === undefined) {
        ctx.addIssue({ code: 'custom', path: at('collection'), message: `Unknown collection "${endpoint.collection}".` });
        return;
      }
      const names = new Set(collection.fields.map((field) => field.name));
      for (const key of ['searchFields', 'hiddenFields'] as const) {
        (endpoint[key] ?? []).forEach((name, ni) => {
          if (!names.has(name)) ctx.addIssue({ code: 'custom', path: [...at(key), ni], message: `Collection "${collection.name}" has no field "${name}".` });
        });
      }
      if (endpoint.ownerField !== undefined) {
        const owner = collection.fields.find((field) => field.name === endpoint.ownerField);
        if (owner === undefined) ctx.addIssue({ code: 'custom', path: at('ownerField'), message: `Collection "${collection.name}" has no field "${endpoint.ownerField}".` });
        else if (owner.type !== 'number' && owner.type !== 'relation') ctx.addIssue({ code: 'custom', path: at('ownerField'), message: 'The owner field holds a user id: use a number field.' });
        if (endpoint.auth !== 'bearer') ctx.addIssue({ code: 'custom', path: at('ownerField'), message: 'ownerField needs auth: "bearer", so the endpoint knows who is asking.' });
      }
      const allowed: Record<(typeof CRUD_ACTIONS)[number], readonly HttpMethod[]> = {
        list: ['GET'],
        get: ['GET'],
        create: ['POST'],
        update: ['PUT', 'PATCH'],
        delete: ['DELETE'],
      };
      if (!allowed[endpoint.action].includes(endpoint.method)) {
        ctx.addIssue({ code: 'custom', path: at('method'), message: `A crud "${endpoint.action}" endpoint uses ${allowed[endpoint.action].join(' or ')}.` });
      }
      const needsId = endpoint.action === 'get' || endpoint.action === 'update' || endpoint.action === 'delete';
      for (const path of [endpoint.path, ...(endpoint.aliases ?? [])]) {
        const hasId = path.split('/').includes(':id');
        if (needsId !== hasId) ctx.addIssue({ code: 'custom', path: at('path'), message: needsId ? 'This action needs an ":id" segment in the path.' : 'This action takes no ":id" segment.' });
      }
    });
  })
  .meta({ title: 'backend.json', description: `A ${BRAND.product.name} definition.` });

export type ContentField = z.infer<typeof ContentFieldSchema>;
export type ContentType = z.infer<typeof ContentTypeSchema>;
export type ContentConfigValue = z.infer<typeof ContentConfig>;
export type Proxy = z.infer<typeof ProxySchema>;
export type Backend = z.infer<typeof BackendSchema>;
export type BackendInput = z.input<typeof BackendSchema>;
export type Field = z.infer<typeof FieldSchema>;
export type Collection = z.infer<typeof CollectionSchema>;
export type Endpoint = z.infer<typeof EndpointSchema>;
export type UsersEndpoint = Extract<Endpoint, { type: 'users' }>;
export type AuthEndpoint = Extract<Endpoint, { type: 'auth' }>;
export type UploadEndpoint = Extract<Endpoint, { type: 'upload' }>;
export type HandlerEndpoint = Extract<Endpoint, { type: 'handler' }>;
export type SseEndpoint = Extract<Endpoint, { type: 'sse' }>;
export type WebsocketEndpoint = Extract<Endpoint, { type: 'websocket' }>;
export type GraphqlEndpoint = Extract<Endpoint, { type: 'graphql' }>;
export type CrudEndpoint = Extract<Endpoint, { type: 'crud' }>;
export type InboxEndpoint = Extract<Endpoint, { type: 'inbox' }>;
/** The method of an endpoint: an HTTP method, or `ANY` for an inbox. */
export type EndpointMethod = Endpoint['method'];
export type AuthConfigValue = z.infer<typeof AuthConfig>;
export type ImportRecord = z.infer<typeof ImportRecordSchema>;
export type RequestSchemasValue = z.infer<typeof RequestSchemas>;
export type StaticEndpoint = Extract<Endpoint, { type: 'static' }>;
export type Scenario = z.infer<typeof ScenarioSchema>;
export type ScenarioCondition = z.infer<typeof ScenarioConditionSchema>;
export type ScenarioThen = z.infer<typeof ScenarioThenSchema>;

export interface Issue {
  path: string;
  message: string;
}

/** `endpoints[0].path` style paths for Zod issues. */
export function formatIssuePath(path: readonly PropertyKey[]): string {
  let out = '';
  for (const key of path) out += typeof key === 'number' ? `[${key}]` : out === '' ? String(key) : `.${String(key)}`;
  return out === '' ? '(root)' : out;
}

export function issuesFromZod(error: z.ZodError): Issue[] {
  return error.issues.map((issue) => ({ path: formatIssuePath(issue.path), message: issue.message }));
}

export class DefinitionError extends Error {
  readonly issues: Issue[];
  constructor(message: string, issues: Issue[] = []) {
    super(issues.length === 0 ? message : `${message}\n${issues.map((issue) => `  ${issue.path}: ${issue.message}`).join('\n')}`);
    this.name = 'DefinitionError';
    this.issues = issues;
  }
}

/** Parses a definition. Every problem is named by its path. */
export function parseBackend(input: unknown, label = 'backend.json'): Backend {
  const result = BackendSchema.safeParse(input);
  if (!result.success) throw new DefinitionError(`${label} is not valid:`, issuesFromZod(result.error));
  return result.data;
}

/** The JSON Schema of `backend.json`, as written to `schemas/backend.schema.json`. */
export function backendJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(BackendSchema, { io: 'input', unrepresentable: 'any' });
}
