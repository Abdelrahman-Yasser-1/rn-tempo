import { randomBytes, randomUUID } from 'node:crypto';
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { join } from 'node:path';

import { redactUrl } from './shared/redact.ts';
import { RequestLog } from './shared/request-log.ts';
import { BUILTIN_SCENARIOS, SCENARIO_HEADER } from './shared/scenarios.ts';
import { chooseScenario, conditionMatches, findScenario, type HandedTo, type MatchInput, type ScenarioChoice } from './scenario-match.ts';

import { FolderTrust, untrustedFolder } from './folder-trust.ts';

import { AccessKey } from './access-key.ts';
import { Accounts } from './accounts.ts';
import { authHandler, AuthService, notSignedIn, usersHandler } from './auth.ts';
import { ContentService, modelOf } from './content.ts';
import { handleContent } from './content-public.ts';
import { crudHandler } from './crud.ts';
import { EventBus } from './events.ts';
import { GraphqlRuntime, type GqlContext } from './graphql.ts';
import { buildGraphqlModel } from './graphql-schema.ts';
import { GRAPHQL_WS_PROTOCOL, runGraphqlSocket } from './graphql-ws.ts';
import { hiddenFieldsByCollection, Realtime } from './realtime.ts';
import { sseHandler } from './sse.ts';
import { bearerFrom, LiveSocket, protocolsForLog, refuseUpgrade, WebSocketService, type LiveLogEntry } from './websocket.ts';
import { createHandlerRpc } from './handler-host.ts';
import { HandlerFileError, handlerFailure, HandlerPool, replyFromHandler, resolveHandlerFile, type RunResult } from './handlers.ts';
import { DATABASE_FILE, readSeedFile, type BackendFolder } from './folder.ts';
import { jsonReply, loggableBody, problemReply, readJson, type Reply, type RequestCtx } from './http.ts';
import type { EngineLogger } from './logs.ts';
import { downloadReply, MediaService, uploadFailure, uploadJson } from './media.ts';
import { Rng } from './import/generate.ts';
import { noteOf, paceRequest, planNetwork, requestSeed, sleepFor, testModeOf, withScenarioDelay, type NetworkPlan, type RequestPlan } from './network.ts';
import { TEST_MODE_NOW, TEST_MODE_SEED } from './constants.ts';
import { fill, PlaceholderError, type PlaceholderContext } from './placeholders.ts';
import { cleanHeaders, errorBody, expandTemplate, isTemplateRef, wrapBody, wrapperOf } from './responses.ts';
import { mountPath, Router, type Handler, type Params } from './router.ts';
import { toCtx } from './server.ts';
import { buildRequestValidator, invalidRequest, invalidRequestsMode, missingHeadersMode, missingRequiredHeaders } from './import/request-validation.ts';
import type { Backend, Collection, Endpoint, GraphqlEndpoint, StaticEndpoint } from './schema.ts';
import { Stats } from './stats.ts';
import { Store, type Plan, type RenameHints } from './store.ts';
import { loadJwtSecret } from './tokens.ts';
import { faultsActive, planFaults, RateLimiter, rateHeaders, type FaultCounts, type FaultPlan } from './faults.ts';
import type { OutboundPolicy, Transport } from './outbound.ts';
import { SecretStore } from './secrets.ts';
import { WebhookService } from './webhooks.ts';
import { Inbox } from './inbox.ts';
import { OauthService } from './oauth.ts';
import { PushService, type PushTransport } from './push.ts';
import { httpTransport } from './outbound.ts';
import { forwardToTarget } from './proxy.ts';
import { ProxyRecorder } from './proxy-record.ts';
import { NETWORK_WINDOW_MINUTES, NetworkClients } from './network-clients.ts';
import type { NetworkDeviceList } from './shared/admin-api.ts';
import { INBOX_MAX_BODY_BYTES } from './schema.ts';

export interface EngineOptions {
  requireTrust?: boolean;
  /** Override the machine user data home for isolated embedded engines. */
  userDataHome?: string;
  /** Waits for a delay. Tests pass a faster one. It must return early when `signal` aborts. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** Keep the database in memory (SQLite `:memory:`) instead of `.data/db.sqlite`. The test kit uses it; nothing survives `close()`. */
  memory?: boolean;
  /** Test mode for every request: no delays, throttling or timeouts, a fixed clock and seeded random values. */
  testMode?: boolean;
  /**
   * Fixed tokens for a test suite that asserts exact token strings. Programmatic only (never read from `backend.json`):
   * the test kit passes them, and `startBackend` drops them unless `testMode` is on, the listener is loopback and the
   * backend is not mounted by a team server. Signing in as `username` returns exactly these tokens; the access token
   * signs that user in and the refresh token trades for the same pair, until the user's tokens are revoked (a password
   * change, a revoke, a disable) or the user is gone.
   */
  testTokens?: { username: string; accessToken: string; refreshToken: string };
  /** The seed of random delays (and of random values outside test mode). A fresh random one by default. */
  seed?: string;
  now?: () => Date;
  /**
   * Decides whether a `bearer` endpoint may be called. The default verifies the JWT and sets `ctx.user`;
   * a replacement should set `ctx.user` too if the endpoints it guards use `ownerField` or handlers.
   */
  authorize?: (ctx: RequestCtx, endpoint: Endpoint) => boolean;
  /** Where engine problems go (`.data/logs/engine.log` when started through `startBackend`). */
  logger?: EngineLogger;
  /** The path the public API is served under when a server mounts it (`/b/<id>`), for the URLs and OpenAPI it hands out. */
  publicPrefix?: string;
  /** Rules for the calls the engine makes to addresses people type (webhooks, the inbox replay). Default: everything allowed (desktop and local web). */
  outbound?: Partial<OutboundPolicy>;
  /** Sends webhook deliveries (tests pass a fake). Without one, test mode captures deliveries and other modes call out over HTTP. */
  webhookTransport?: Transport;
  /** Reaches Google and Apple for the push test sender (tests pass fakes: nothing in the suite touches the network). */
  pushTransport?: PushTransport;
  /** Where APNs is (tests point it at a local HTTP/2 server). */
  apnsOrigin?: (sandbox: boolean) => string;
  /** Called with every request log entry, after redaction. */
  onRequest?: (entry: ReturnType<RequestLog['record']>, endpointId: string | undefined) => void;
}

interface State {
  definition: Backend;
  router: Router;
  /** The running GraphQL schema of each `graphql` endpoint, by endpoint id. */
  graphql: Map<string, GraphqlRuntime>;
}

type Held = 'ok' | 'closed' | 'abandoned';

/** How often scheduled content is checked. */
export const SCHEDULE_TICK_MS = 30_000;

/** Refuses a WebSocket upgrade that is not signed in: 403 when the session cookie was refused for its Origin, else 401. */
function refuseSignIn(socket: Duplex, ctx: RequestCtx): void {
  if (ctx.csrfRefused === true) return refuseUpgrade(socket, 403, 'Origin not allowed for a cookie session');
  refuseUpgrade(socket, 401, 'Invalid or expired token', { 'WWW-Authenticate': 'Bearer' });
}

/**
 * The running backend: a definition, its database, the route table built from it, the scenario picks and
 * the request log. `applyDefinition` swaps the route table in one assignment; a request holds the table it
 * started with, so in-flight requests finish on the old one.
 */
export class Engine {
  readonly folder: BackendFolder;
  readonly folderTrust: FolderTrust;
  readonly accessKey: AccessKey;
  readonly store: Store;
  readonly requests = new RequestLog();
  /** Proxied responses kept while `proxy.record` is on (T17.H2). */
  readonly recordings = new ProxyRecorder();
  readonly stats = new Stats();
  /** Phones and other devices that sent requests over the local network lately (T17.F1). A team-mounted engine keeps none. */
  readonly networkDevices = new NetworkClients();
  readonly startedAt = new Date().toISOString();
  /** The SQLite file, or null when the database is in memory. */
  readonly databasePath: string | null;
  /** `/b/<id>` when the team server mounts this backend, else empty. */
  readonly publicPrefix: string;
  /** App users, tokens and the JWT checks. */
  readonly auth: AuthService;
  /** Stored files (`.data/media`). */
  readonly media: MediaService;
  /** Content types' entries, versions and the public reads. */
  readonly content: ContentService;
  /** Workers that run `handler` endpoints. */
  readonly handlers: HandlerPool;
  /** Data change events (`products.created`, `content.published`, a handler's `ctx.emit`). Published after the write commits. */
  readonly events: EventBus;
  /** The connected clients of SSE, WebSocket and GraphQL endpoints. */
  readonly realtime: Realtime;
  /** The `ws` servers of websocket endpoints. */
  readonly sockets = new WebSocketService();
  /** `.data/secrets.json`: the signing secrets, push credentials and OAuth keys. */
  readonly secrets: SecretStore;
  /** What this engine may call out to (webhooks, inbox replay). */
  readonly outbound: OutboundPolicy;
  /** Outgoing webhooks and their delivery log. */
  readonly webhooks: WebhookService;
  /** The mock OAuth 2.0 / OpenID Connect provider. */
  readonly oauth: OauthService;
  /** Counts of simulated faults since the engine started. */
  readonly faultCounts: FaultCounts = { rateLimited: 0, failed: 0, dropped: 0, offline: 0 };
  private readonly limiter = new RateLimiter();
  /** The push test sender (FCM and APNs). */
  readonly push: PushService;
  /** What `inbox` endpoints captured. */
  readonly inbox: Inbox;
  /** Sends the calls people ask for by hand (a replay). Webhooks use the same one. */
  readonly outboundTransport: Transport;
  private state: State;
  private readonly options: Required<Pick<EngineOptions, 'sleep' | 'now' | 'authorize'>> & Pick<EngineOptions, 'onRequest' | 'logger'>;
  /** Turns delays off for every request (`--test-mode`). */
  readonly testMode: boolean;
  private readonly seed: string;
  /** Whether the caller gave a seed (`--seed`): `random` rotations are then repeatable. */
  private readonly seeded: boolean;
  private requestCounter = 0;
  private closed = false;
  /** What `{{now}}` shows in test mode. A test kit can move it. */
  testClock = new Date(TEST_MODE_NOW);
  /** The `{{seq}}` counter of each endpoint (requests that reached it). Test kits reset it per session. */
  private readonly sequences = new Map<string, number>();
  private readonly scenarioPicks = new Map<string, string>();
  /** Where a scenario's `then` handed over, per endpoint: a scenario name, or `null` for the normal response. */
  private readonly handovers = new Map<string, HandedTo>();
  /** How many requests each endpoint's `sequential` rotation has answered (in memory, so a restart starts again). */
  private readonly rotationCounts = new Map<string, number>();
  /** The seeded generators of `random` rotations, one per endpoint, when the engine has a seed or runs in test mode. */
  private readonly rotationRngs = new Map<string, Rng>();
  /** The scenario that answered an endpoint's last requests, and how many in a row (for `then.after`). */
  private readonly scenarioRuns = new Map<string, { name: string; count: number }>();
  private queue: Promise<unknown> = Promise.resolve();
  private readonly dueTimer: NodeJS.Timeout;

  private constructor(folder: BackendFolder, store: Store, content: ContentService, state: State, options: EngineOptions) {
    this.folder = folder;
    this.accessKey = new AccessKey(folder.dataDir);
    this.folderTrust = new FolderTrust(folder.dir, options.requireTrust, options.userDataHome);
    this.databasePath = options.memory === true ? null : join(folder.dataDir, DATABASE_FILE);
    this.store = store;
    this.state = state;
    this.publicPrefix = options.publicPrefix ?? '';
    this.testMode = options.testMode === true;
    this.seed = options.seed ?? randomBytes(8).toString('hex');
    this.seeded = options.seed !== undefined;
    const now = options.now ?? ((): Date => new Date());
    this.auth = new AuthService(new Accounts(store.db, now), loadJwtSecret(folder.dataDir), () => this.state.definition.auth, now, () => {
      const origins = this.state.definition.cors?.origins;
      return origins === undefined || origins === '*' ? [] : origins;
    }, options.testMode === true ? options.testTokens : undefined);
    this.media = new MediaService(folder.dataDir, store.db, now);
    this.content = content;
    this.handlers = new HandlerPool(options.logger, () => this.folderTrust.allowed);
    this.events = new EventBus(now);
    this.realtime = new Realtime({ events: this.events, definition: () => this.state.definition, now });
    this.secrets = new SecretStore(folder.dataDir);
    this.outbound = { allowPrivate: options.outbound?.allowPrivate ?? true, requireHttps: options.outbound?.requireHttps ?? false, ...(options.outbound?.resolve === undefined ? {} : { resolve: options.outbound.resolve }) };
    this.oauth = new OauthService({ definition: () => this.state.definition, auth: this.auth, accounts: this.auth.accounts, secrets: this.secrets, now, prefix: this.publicPrefix });
    this.inbox = new Inbox(store.db, now);
    this.push = new PushService({ db: store.db, secrets: this.secrets, now, ...(options.pushTransport === undefined ? {} : { transport: options.pushTransport }), ...(options.apnsOrigin === undefined ? {} : { apnsOrigin: options.apnsOrigin }) });
    this.outboundTransport = options.webhookTransport ?? httpTransport;
    this.webhooks = new WebhookService({
      db: store.db,
      definition: () => this.state.definition,
      events: this.events,
      secrets: this.secrets,
      now,
      policy: this.outbound,
      testMode: options.testMode === true || folder.definition.testMode,
      ...(options.webhookTransport === undefined ? {} : { transport: options.webhookTransport }),
      logger: options.logger,
    });
    store.onChange = (change): void => this.events.emit(`${change.payload.collection}.${change.action}`, change.payload);
    content.onEvent = (name, payload): void => this.events.emit(name, payload);
    this.options = {
      sleep: options.sleep ?? sleepFor,
      now,
      authorize: options.authorize ?? ((ctx): boolean => this.auth.authenticate(ctx)),
      ...(options.onRequest === undefined ? {} : { onRequest: options.onRequest }),
      ...(options.logger === undefined ? {} : { logger: options.logger }),
    };
    // Scheduled entries also go live while nobody reads (a read publishes them too).
    this.dueTimer = setInterval(() => {
      try {
        this.content.publishDue();
      } catch (error) {
        this.options.logger?.warn({ err: error instanceof Error ? error.message : String(error) }, 'publishing scheduled content failed');
      }
    }, SCHEDULE_TICK_MS);
    this.dueTimer.unref();
  }

  /** Opens the database, migrates it to the folder's definition (seeding new collections) and builds the routes. */
  static start(folder: BackendFolder, options: EngineOptions = {}): Engine {
    const store = Store.open(options.memory === true ? ':memory:' : join(folder.dataDir, DATABASE_FILE));
    const content = new ContentService(store.db, options.now ?? ((): Date => new Date()));
    try {
      const contentPlan = content.plan(modelOf(folder.definition));
      store.migrate(folder.definition.collections, {
        seedRows: (collection) => seedRows(folder.dir, collection),
        within: () => contentPlan.run(),
      });
    } catch (error) {
      store.close();
      throw error;
    }
    try {
      const engine = new Engine(folder, store, content, { definition: folder.definition, router: new Router([], undefined), graphql: new Map() }, options);
      engine.state = engine.build(folder.definition);
      engine.seedUsers();
      engine.webhooks.start();
      return engine;
    } catch (error) {
      store.close();
      throw error;
    }
  }

  /** Creates the `auth.seedUsers` that were never seeded before. A user deleted later is not brought back. */
  private seedUsers(): void {
    const key = 'seeded_users';
    const row = this.store.db.prepare('SELECT value FROM _meta WHERE key = ?').get(key);
    const seeded = new Set<string>(row === undefined ? [] : (JSON.parse(String(row.value)) as string[]));
    const created = this.auth.seed(this.state.definition.auth.seedUsers, seeded);
    if (created.length === 0) return;
    for (const name of created) seeded.add(name);
    this.store.db.prepare('INSERT INTO _meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify([...seeded]));
  }

  /** Whether the endpoint for this request reads its own body (uploads), so the listener must not. */
  streamsBody(method: string, path: string): boolean {
    const match = this.state.router.match(method, path);
    return match.kind === 'found' && (match.route.endpoint.type === 'upload' || match.route.endpoint.type === 'inbox');
  }

  /** The URL a stored file is served from: the first `download` endpoint, else the conventional `/media/<id>`. */
  mediaUrl(id: string, origin?: string): string {
    const download = this.state.definition.endpoints.find((endpoint) => endpoint.type === 'download');
    const path = download === undefined ? '/media/:id' : download.path;
    return `${origin ?? ''}${this.publicPrefix}${mountPath(this.state.definition.basePath, path).replace(':id', id)}`;
  }

  get definition(): Backend {
    return this.state.definition;
  }

  get router(): Router {
    return this.state.router;
  }

  close(): void {
    this.closed = true;
    clearInterval(this.dueTimer);
    this.webhooks.close();
    this.realtime.closeAll();
    this.sockets.close();
    void this.handlers.close();
    this.store.close();
  }

  private build(definition: Backend): State {
    const collections = new Map(definition.collections.map((collection) => [collection.name, collection]));
    const routes: { endpoint: Endpoint; path: string; handler: Handler }[] = [];
    const graphql = new Map<string, GraphqlRuntime>();
    for (const endpoint of definition.endpoints) {
      const handler = this.handlerFor(endpoint, collections, graphql, definition);
      for (const path of [endpoint.path, ...(endpoint.aliases ?? [])]) routes.push({ endpoint, path, handler });
    }
    return { definition, router: new Router(routes, definition.basePath), graphql };
  }

  private handlerFor(endpoint: Endpoint, collections: Map<string, Collection>, graphql: Map<string, GraphqlRuntime>, definition: Backend): Handler {
    switch (endpoint.type) {
      case 'crud': {
        const collection = collections.get(endpoint.collection);
        if (collection === undefined) throw new Error(`Unknown collection "${endpoint.collection}".`);
        return crudHandler(endpoint, collection, this.store, this.options.now, {
          mediaRecord: (id) => this.media.get(id),
          mediaUrl: (id, origin) => this.mediaUrl(id, origin),
        });
      }
      case 'auth':
        return authHandler(endpoint, this.auth, { path: () => (this.publicPrefix === '' ? (this.state.definition.basePath ?? '/') : `${this.publicPrefix}/`) });
      case 'users':
        return usersHandler(endpoint, this.auth);
      case 'upload':
        return async (ctx) => {
          try {
            const limit = endpoint.maxBytes ?? this.state.definition.media.maxBytes;
            // Slow uploads are paced here, right before the body is read, because an upload reads its own stream.
            const uploadKbps = ctx.plan?.network.uploadKbps;
            if (uploadKbps !== undefined && ctx.stream !== undefined) paceRequest(ctx.stream, uploadKbps);
            const records = await this.media.receive(ctx, { maxBytes: limit, multiple: endpoint.multiple, uploadedBy: ctx.user?.id });
            return uploadJson(
              records.map((record) => this.media.describe(record, this.mediaUrl(record.id, ctx.origin))),
              endpoint.multiple,
            );
          } catch (error) {
            return uploadFailure(error);
          }
        };
      case 'download':
        return (ctx, params) => downloadReply(this.media, params.id ?? '', ctx.headers);
      case 'static': {
        const validator = buildRequestValidator(endpoint.request);
        const headersMode = missingHeadersMode(endpoint.request, definition.missingHeaders);
        const invalidMode = invalidRequestsMode(endpoint.request, definition.invalidRequests);
        return (ctx, params) => {
          if (headersMode === 'reject' && ctx.missingHeaders !== undefined && ctx.missingHeaders.length > 0) {
            return invalidRequest(ctx.missingHeaders.map((name) => ({ path: `headers.${name}`, message: 'This header is required.' })));
          }
          if (validator !== undefined) {
            const found = validator.check(ctx, params);
            if (invalidMode === 'reject') {
              if (!Array.isArray(found)) return found;
              if (found.length > 0) return invalidRequest(found);
            } else if (!Array.isArray(found)) {
              ctx.requestIssues = [{ path: 'body', message: 'The request body is not valid JSON.' }];
            } else if (found.length > 0) {
              ctx.requestIssues = found;
            }
          }
          return this.staticReply(endpoint, ctx.values ?? this.placeholders(ctx, endpoint, params));
        };
      }
      case 'inbox':
        return async (ctx) => {
          const uploadKbps = ctx.plan?.network.uploadKbps;
          if (uploadKbps !== undefined && ctx.stream !== undefined) paceRequest(ctx.stream, uploadKbps);
          const read = ctx.stream === undefined ? { ok: true as const, bytes: Buffer.from(ctx.bodyText) } : await readRaw(ctx.stream, INBOX_MAX_BODY_BYTES);
          if (!read.ok) return problemReply(413, { title: 'Payload Too Large', detail: `The inbox keeps bodies up to ${String(INBOX_MAX_BODY_BYTES)} bytes.` });
          ctx.bodyNote = `[${String(read.bytes.length)} bytes captured by the inbox]`;
          this.inbox.capture({ endpointId: endpoint.id, method: ctx.method, path: ctx.path, query: new URL(ctx.url, 'http://local').search.replace(/^\?/, ''), headers: ctx.headers, body: read.bytes, keep: endpoint.keep, status: endpoint.status });
          return this.staticReply(endpoint, ctx.values ?? this.placeholders(ctx, endpoint, {}));
        };
      case 'sse':
        return sseHandler(endpoint, { realtime: this.realtime, zeroed: (headers) => this.delaysZeroed(headers), now: this.options.now });
      case 'graphql': {
        const runtime = this.graphqlRuntime(endpoint, definition);
        graphql.set(endpoint.id, runtime);
        return async (ctx) => {
          // An open endpoint still knows who is calling when a token comes with the request (`{{user.id}}`, handler resolvers).
          if (ctx.user === undefined && ctx.headers.authorization !== undefined) this.options.authorize(ctx, endpoint);
          const values = ctx.values ?? this.placeholders(ctx, endpoint, {});
          values.user = ctx.user;
          return runtime.handleHttp(ctx, { request: ctx, user: ctx.user, values });
        };
      }
      case 'websocket':
        return () => problemReply(426, { title: 'Upgrade Required', detail: 'This is a WebSocket endpoint: connect with ws:// or wss://.', headers: { upgrade: 'websocket' } });
      case 'handler':
        return async (ctx, params) => {
          const label = endpoint.id;
          let file: string;
          try {
            file = resolveHandlerFile(this.folder.dir, endpoint.file);
          } catch (error) {
            if (!(error instanceof HandlerFileError)) throw error;
            this.options.logger?.warn({ handler: label }, error.message);
            return problemReply(500, { detail: error.message });
          }
          this.handlers.watchFolder(join(this.folder.dir, 'handlers'));
          let body: unknown;
          if (ctx.bodyText !== '') {
            if (/json/i.test(String(ctx.headers['content-type'] ?? ''))) {
              const parsed = readJson(ctx);
              if (!parsed.ok) return parsed.reply;
              body = parsed.value;
            } else body = ctx.bodyText;
          }
          const result = await this.handlers.run({
            file,
            label,
            timeoutMs: endpoint.timeoutMs,
            scenario: ctx.scenario,
            origin: ctx.origin,
            req: {
              method: ctx.method,
              path: ctx.path,
              params,
              query: Object.fromEntries(ctx.query),
              headers: { ...ctx.headers },
              body,
              user: ctx.user,
            },
            rpc: createHandlerRpc(
              { store: this.store, emit: (name, payload) => this.events.emit(name, payload), userCount: () => this.auth.accounts.list({ limit: 1 }).total, definition: () => this.state.definition, media: this.media, mediaUrl: (id, origin) => this.mediaUrl(id, origin), logger: this.options.logger },
              label,
            ),
          });
          if (result.kind === 'ok') return replyFromHandler(result.value);
          this.options.logger?.warn({ handler: label, outcome: result.kind, ...(result.kind === 'timeout' ? { timeoutMs: endpoint.timeoutMs } : { message: result.message }) }, 'handler did not finish');
          return handlerFailure(result);
        };
    }
  }

  private graphqlRuntime(endpoint: GraphqlEndpoint, definition: Backend): GraphqlRuntime {
    const model = buildGraphqlModel(definition, endpoint, hiddenFieldsByCollection(definition));
    return new GraphqlRuntime(
      model,
      { maxDepth: endpoint.maxDepth, maxFields: endpoint.maxFields, maxQueryBytes: endpoint.maxQueryBytes, introspection: endpoint.introspection, requireAuth: endpoint.requireAuth },
      {
        store: this.store,
        definition: () => this.state.definition,
        events: this.events,
        mediaExists: (id) => this.media.has(id),
        hidden: (collection) => {
          const set = new Set(hiddenFieldsByCollection(this.state.definition).get(collection) ?? []);
          for (const entry of endpoint.schema.hiddenFields ?? []) if (entry.startsWith(`${collection}.`)) set.add(entry.slice(collection.length + 1));
          return set;
        },
        callHandler: (file, label, context, body) => this.callHandlerFile(file, label, context, body),
      },
      endpoint.id,
    );
  }

  /** Runs a handler file for something that is not a `handler` endpoint (a GraphQL field resolver). */
  private async callHandlerFile(file: string, label: string, context: GqlContext, body: unknown): Promise<RunResult> {
    let resolved: string;
    try {
      resolved = resolveHandlerFile(this.folder.dir, file);
    } catch (error) {
      if (!(error instanceof HandlerFileError)) throw error;
      this.options.logger?.warn({ handler: label }, error.message);
      return { kind: 'error', message: error.message };
    }
    this.handlers.watchFolder(join(this.folder.dir, 'handlers'));
    const ctx = context.request;
    return this.handlers.run({
      file: resolved,
      label,
      timeoutMs: 5000,
      scenario: undefined,
      origin: ctx.origin,
      req: { method: ctx.method, path: ctx.path, params: {}, query: Object.fromEntries(ctx.query), headers: { ...ctx.headers }, body, user: context.user },
      rpc: createHandlerRpc(
        { store: this.store, emit: (name, payload) => this.events.emit(name, payload), userCount: () => this.auth.accounts.list({ limit: 1 }).total, definition: () => this.state.definition, media: this.media, mediaUrl: (id, origin) => this.mediaUrl(id, origin), logger: this.options.logger },
        label,
      ),
    });
  }

  /** Runs definition changes one at a time. */
  private serialize<T>(task: () => T | Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /**
   * Migrates the database to `next` and swaps the routes. Throws MigrationConfirmError when data would be
   * deleted and `confirm` is not set; nothing changes then.
   */
  applyDefinition(next: Backend, options: { confirm?: boolean; hints?: RenameHints } = {}): Promise<Plan> {
    return this.serialize(() => {
      const contentPlan = this.content.plan(modelOf(next), options.hints?.contentFields);
      const plan = this.store.migrate(next.collections, {
        ...(options.hints === undefined ? {} : { hints: options.hints }),
        ...(options.confirm === undefined ? {} : { confirm: options.confirm }),
        seedRows: (collection) => seedRows(this.folder.dir, collection),
        extraLost: contentPlan.lost,
        within: () => contentPlan.run(),
      });
      this.options.logger?.info({ ops: plan.ops.map((op) => op.op) }, 'definition applied');
      const state = this.build(next);
      this.state = state;
      this.realtime.reconcile(next);
      this.seedUsers();
      const ids = new Set(next.endpoints.map((endpoint) => endpoint.id));
      for (const id of this.scenarioPicks.keys()) if (!ids.has(id)) this.scenarioPicks.delete(id);
      // A changed definition can change any hand-over, so every one starts again.
      this.handovers.clear();
      this.scenarioRuns.clear();
      for (const id of this.rotationCounts.keys()) if (!ids.has(id)) this.rotationCounts.delete(id);
      for (const id of this.rotationRngs.keys()) if (!ids.has(id)) this.rotationRngs.delete(id);
      for (const id of this.sequences.keys()) if (!ids.has(id)) this.sequences.delete(id);
      return plan;
    });
  }

  /**
   * "Reset to seed": every collection gets its seed rows again (ids start again) and the app users are replaced by
   * `auth.seedUsers`, which also signs everyone out. One transaction: a bad seed file leaves everything as it was.
   * The definition, uploaded files, content entries and logs stay. Runs between definition changes.
   */
  resetToSeed(): Promise<{ rows: Record<string, number>; users: number }> {
    return this.serialize(() => {
      const definition = this.state.definition;
      const rows = this.store.transaction(() => {
        const counts: Record<string, number> = {};
        for (const collection of definition.collections) counts[collection.name] = this.store.replaceWithSeed(collection.name, seedRows(this.folder.dir, collection));
        // Sessions go with their users (ON DELETE CASCADE).
        this.store.db.exec('DELETE FROM _users');
        this.store.db.prepare("DELETE FROM _meta WHERE key = 'seeded_users'").run();
        return counts;
      });
      this.seedUsers();
      return { rows, users: this.auth.accounts.list({ limit: 1 }).total };
    });
  }

  // ---- scenarios

  activeScenarios(): Record<string, string> {
    return Object.fromEntries(this.scenarioPicks);
  }

  scenarioNames(endpoint: Endpoint): string[] {
    return Object.keys({ ...BUILTIN_SCENARIOS, ...endpoint.scenarios });
  }


  /** Picks a scenario for an endpoint until cleared. Returns false for an unknown endpoint or scenario. */
  setScenario(endpointId: string, name: string): boolean {
    const endpoint = this.state.definition.endpoints.find((candidate) => candidate.id === endpointId);
    if (endpoint === undefined || findScenario(endpoint, name) === undefined) return false;
    this.scenarioPicks.set(endpointId, name);
    this.restartHandover(endpointId);
    return true;
  }

  /** Clears the forced scenario of one endpoint, or of all, and starts their `then` hand-overs again. */
  clearScenario(endpointId?: string): void {
    if (endpointId === undefined) {
      this.scenarioPicks.clear();
      this.handovers.clear();
      this.scenarioRuns.clear();
    } else {
      this.scenarioPicks.delete(endpointId);
      this.restartHandover(endpointId);
    }
  }

  /**
   * The next scenario of an endpoint's rotation. `sequential` counts requests (in memory); `random` uses a generator
   * seeded from the engine's seed (or the fixed test-mode seed) when there is one, else `Math.random`.
   */
  private rotate(endpointId: string, names: readonly string[], testMode: boolean): string {
    const endpoint = this.state.definition.endpoints.find((candidate) => candidate.id === endpointId);
    if (endpoint?.rotation === 'random') {
      const seeded = this.seeded || testMode;
      let rng = this.rotationRngs.get(endpointId);
      if (seeded && rng === undefined) {
        rng = new Rng(`${testMode ? TEST_MODE_SEED : this.seed}:rotation:${endpointId}`);
        this.rotationRngs.set(endpointId, rng);
      }
      const index = seeded && rng !== undefined ? rng.int(0, names.length - 1) : Math.floor(Math.random() * names.length);
      return names[index] ?? names[0] ?? '';
    }
    const count = this.rotationCounts.get(endpointId) ?? 0;
    this.rotationCounts.set(endpointId, count + 1);
    return names[count % names.length] ?? names[0] ?? '';
  }

  /** Starts an endpoint's rotation again from its first scenario. False for an unknown endpoint. */
  resetRotation(endpointId: string): boolean {
    if (!this.state.definition.endpoints.some((candidate) => candidate.id === endpointId)) return false;
    this.rotationCounts.delete(endpointId);
    this.rotationRngs.delete(endpointId);
    return true;
  }

  private restartHandover(endpointId: string): void {
    this.handovers.delete(endpointId);
    this.scenarioRuns.delete(endpointId);
  }

  /** The scenario a request gets without the header: where a hand-over went (`null`: the normal response), else the forced one. */
  private standingPick(endpointId: string): string | undefined {
    const handed = this.handovers.get(endpointId);
    if (handed !== undefined) return handed ?? undefined;
    return this.scenarioPicks.get(endpointId);
  }

  /**
   * Counts a request in its scenario's run and hands over when the scenario's `then` says so. The request that completes
   * the run, or matches `then.when`, still gets this scenario; the next one gets the new one. A request with the
   * `x-tempo-scenario` header is a one-off and counts for nothing; a normal answer ends the run.
   */
  private advanceHandover(endpointId: string, choice: ScenarioChoice, input: MatchInput): void {
    if (choice.matchedBy === 'header' || ('rotated' in choice && choice.rotated === true)) return;
    if (!('scenario' in choice)) {
      this.scenarioRuns.delete(endpointId);
      return;
    }
    const run = this.scenarioRuns.get(endpointId);
    const count = run?.name === choice.name ? run.count + 1 : 1;
    const then = choice.scenario.then;
    if (then !== undefined && (then.after !== undefined ? count >= then.after : (then.when ?? []).every((condition) => conditionMatches(condition, input)))) {
      this.handovers.set(endpointId, then.scenario ?? null);
      this.scenarioRuns.delete(endpointId);
    } else {
      this.scenarioRuns.set(endpointId, { name: choice.name, count });
    }
  }

  // ---- network simulation

  /**
   * The delay and throttling of a request, worked out from its endpoint, the scenario it picks and its headers. The public
   * listener calls it before the body is read; `handle` calls it when nobody did. A random delay is drawn from an RNG seeded
   * with this request's number, so the same number always gives the same delay.
   */
  planRequest(method: string, path: string, headers: IncomingHttpHeaders, router: Router = this.state.router): RequestPlan {
    const found = router.match(method, path);
    const endpoint = found.kind === 'found' ? found.route.endpoint : undefined;
    const definition = this.state.definition;
    const { testMode, zeroed } = testModeOf({ engine: this.testMode, definition: definition.testMode, headers });
    const requestId = (this.requestCounter += 1);
    const header = headers[SCENARIO_HEADER];
    const picked = typeof header === 'string' && header !== '' ? header : endpoint === undefined ? undefined : this.standingPick(endpoint.id);
    const scenario = endpoint === undefined || picked === undefined ? undefined : findScenario(endpoint, picked);
    const seedText = requestSeed(testMode ? TEST_MODE_SEED : this.seed, requestId);
    const network = planNetwork({ definition, endpoint, scenario, zeroed, rng: new Rng(seedText) });
    // Faults only touch requests that reach an endpoint, and are off in test mode unless the request opts in.
    const faults = planFaults({ backend: definition.faults, endpoint: endpoint?.faults, endpointId: endpoint?.id, active: endpoint !== undefined && faultsActive(testMode, headers), rng: new Rng(`${seedText}:faults`) });
    if (faults.slowDownload !== undefined) network.downloadKbps = faults.slowDownload;
    if (faults.slowUpload !== undefined) network.uploadKbps = faults.slowUpload;
    return { requestId, testMode, network, faults };
  }

  /** Whether delays are 0 for a request with these headers (test mode, unless it asks for its delays back). */
  delaysZeroed(headers: IncomingHttpHeaders): boolean {
    return testModeOf({ engine: this.testMode, definition: this.state.definition.testMode, headers }).zeroed;
  }

  // ---- live connections (WebSocket upgrades)

  /** Records a connect, a message or a disconnect of a live connection in the request log (method `WS`) and the stats. */
  recordLive(entry: LiveLogEntry): void {
    if (this.closed) return;
    const logged = this.requests.record(
      { method: 'WS', url: redactUrl(entry.url), status: entry.status, ms: entry.ms, reqHeaders: entry.headers ?? {}, reqBody: entry.reqBody, resBody: entry.resBody, operation: entry.operation },
      this.options.now(),
    );
    this.stats.record(entry.endpointId, entry.status, entry.ms, entry.operation);
    this.options.onRequest?.(logged, entry.endpointId);
  }

  /**
   * An HTTP Upgrade request on the public listener. The path picks a `websocket` endpoint (or a `graphql` one, for
   * subscriptions); the bearer token, the limits and the endpoint's own rules are checked before the socket becomes a
   * WebSocket, and a refusal is a plain HTTP answer.
   */
  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer, meta: { scheme?: 'http' | 'https'; ip?: string } = {}): void {
    socket.on('error', () => undefined);
    const ctx = toCtx(req, '', meta.scheme, meta.ip);
    this.noteDevice(ctx);
    const router = this.state.router;
    const found = router.match('GET', ctx.path);
    const endpoint = found.kind === 'found' ? found.route.endpoint : undefined;
    if (endpoint?.type !== 'websocket') {
      const posted = router.match('POST', ctx.path);
      const graphql = posted.kind === 'found' && posted.route.endpoint.type === 'graphql' ? posted.route.endpoint : undefined;
      if (graphql !== undefined && posted.kind === 'found') return this.acceptGraphql({ endpoint: graphql, ctx, params: posted.params, req, socket, head, router });
    }
    if (found.kind !== 'found' || endpoint?.type !== 'websocket') return refuseUpgrade(socket, found.kind === 'none' ? 404 : 400, found.kind === 'none' ? 'No endpoint for this path.' : 'This endpoint is not a WebSocket endpoint.');
    const bearer = bearerFrom(req.headers, ctx.query);
    if (bearer !== undefined && ctx.headers.authorization === undefined) ctx.headers = { ...ctx.headers, authorization: `Bearer ${bearer.token}` };
    ctx.live = true;
    if (endpoint.auth === 'bearer' && !this.options.authorize(ctx, endpoint)) return refuseSignIn(socket, ctx);
    const hub = this.realtime.hub(endpoint.id, 'websocket');
    this.realtime.track(endpoint);
    const ipHash = this.realtime.hashIp(ctx.ip);
    if (hub.refusal(ipHash, endpoint) !== undefined) return refuseUpgrade(socket, 429, 'Too many connections', { 'Retry-After': '5' });
    ctx.plan = this.planRequest('GET', ctx.path, ctx.headers, router);
    const values = this.placeholders(ctx, endpoint, found.params);
    values.user = ctx.user;
    const logHeaders: Record<string, unknown> = { ...req.headers };
    if (req.headers['sec-websocket-protocol'] !== undefined) logHeaders['sec-websocket-protocol'] = protocolsForLog(req.headers['sec-websocket-protocol']);
    this.sockets.accept({
      req,
      socket,
      head,
      endpoint,
      hub,
      ipHash,
      clientId: this.realtime.newId(),
      user: ctx.user?.username,
      values,
      url: ctx.url,
      logHeaders,
      deps: { now: this.options.now, record: (entry) => this.recordLive(entry), zeroed: this.delaysZeroed(req.headers) },
    });
  }

  /** A WebSocket on a `graphql` endpoint's path: subscriptions with the graphql-transport-ws subprotocol. */
  private acceptGraphql(input: { endpoint: GraphqlEndpoint; ctx: RequestCtx; params: Params; req: IncomingMessage; socket: Duplex; head: Buffer; router: Router }): void {
    const { endpoint, ctx, req, socket } = input;
    const runtime = this.state.graphql.get(endpoint.id);
    if (runtime === undefined) return refuseUpgrade(socket, 404, 'No endpoint for this path.');
    ctx.live = true;
    const bearer = bearerFrom(req.headers, ctx.query);
    if (bearer !== undefined) {
      if (ctx.headers.authorization === undefined) ctx.headers = { ...ctx.headers, authorization: `Bearer ${bearer.token}` };
      // A bad token is refused here; a missing one may still come in `connection_init`.
      if (!this.options.authorize(ctx, endpoint) && endpoint.auth === 'bearer') return refuseSignIn(socket, ctx);
    }
    const hub = this.realtime.hub(endpoint.id, 'graphql');
    this.realtime.track(endpoint);
    const ipHash = this.realtime.hashIp(ctx.ip);
    if (hub.refusal(ipHash, endpoint) !== undefined) return refuseUpgrade(socket, 429, 'Too many connections', { 'Retry-After': '5' });
    ctx.plan = this.planRequest('POST', ctx.path, ctx.headers, input.router);
    const values = this.placeholders(ctx, endpoint, input.params);
    values.user = ctx.user;
    const logHeaders: Record<string, unknown> = { ...req.headers };
    if (req.headers['sec-websocket-protocol'] !== undefined) logHeaders['sec-websocket-protocol'] = protocolsForLog(req.headers['sec-websocket-protocol']);
    const deps = { now: this.options.now, record: (entry: LiveLogEntry) => this.recordLive(entry), zeroed: this.delaysZeroed(req.headers) };
    const clientId = this.realtime.newId();
    const maxPayload = Math.min(1_048_576, endpoint.maxQueryBytes + 65_536);
    this.sockets.upgrade(
      endpoint.id,
      { signature: JSON.stringify([maxPayload]), maxPayload, protocol: (offered) => (offered.includes(GRAPHQL_WS_PROTOCOL) ? GRAPHQL_WS_PROTOCOL : false) },
      req,
      socket,
      input.head,
      (ws) => {
        const client = new LiveSocket(ws, hub, { id: clientId, ipHash, connectedAt: this.options.now().toISOString(), maxBuffered: endpoint.maxBufferedBytes, pingIntervalMs: endpoint.pingIntervalMs });
        client.user = ctx.user?.username;
        client.protocol = ws.protocol === '' ? undefined : ws.protocol;
        hub.add(client);
        deps.record({ endpointId: endpoint.id, url: ctx.url, status: 101, ms: 0, headers: logHeaders, resBody: { event: 'connect', client: client.id } });
        if (ws.protocol !== GRAPHQL_WS_PROTOCOL) {
          client.whenGone(() => undefined);
          return client.close(1002, 'Subprotocol not acceptable');
        }
        runGraphqlSocket({
          ws,
          client,
          hub,
          runtime,
          context: { request: ctx, user: ctx.user, values },
          authenticate: (token) => {
            const probe: RequestCtx = { ...ctx, headers: { ...ctx.headers, authorization: `Bearer ${token}` }, user: undefined };
            return this.options.authorize(probe, endpoint) ? probe.user : undefined;
          },
          requireSignIn: endpoint.auth === 'bearer',
          initTimeoutMs: endpoint.initTimeoutMs,
          maxOperations: endpoint.maxOperationsPerConnection,
          deps,
          endpointId: endpoint.id,
          url: ctx.url,
        });
      },
    );
  }

  // ---- requests

  /** Answers one request and records it in the request log. Never throws. */
  async handle(ctx: RequestCtx): Promise<Reply> {
    const started = process.hrtime.bigint();
    const router = this.state.router; // held for the whole request
    const plan = ctx.plan ?? this.planRequest(ctx.method, ctx.path, ctx.headers, router);
    ctx.plan = plan;
    let endpointId: string | undefined;
    let reply: Reply;
    let outcome: Held = 'ok';
    try {
      const publicContent = handleContent(
        { definition: this.state.definition, content: this.content, media: this.media, mediaUrl: (id, origin) => this.mediaUrl(id, origin) },
        ctx,
      );
      const oauthReply = publicContent === undefined ? this.oauth.handle(ctx) : undefined;
      const match = publicContent === undefined && oauthReply === undefined ? router.match(ctx.method, ctx.path) : undefined;
      let choice: ScenarioChoice | undefined;
      if (match?.kind === 'found') {
        endpointId = match.route.endpoint.id;
        if (match.route.endpoint.type === 'static') {
          const missing = missingRequiredHeaders(match.route.endpoint.request, ctx.headers);
          if (missing.length > 0) ctx.missingHeaders = missing;
        }
        const input: MatchInput = { headers: ctx.headers, query: ctx.query, params: match.params, bodyText: ctx.bodyText };
        choice = chooseScenario(match.route.endpoint, input, this.scenarioPicks.get(endpointId), this.handovers.get(endpointId), (names) => this.rotate(endpointId ?? '', names, plan.testMode));
        // Counted when chosen, not when answered, so requests sent together still hand over after the right number.
        this.advanceHandover(endpointId, choice, input);
        // The plan was made before the body was read, so it only knew the header, the hand-over and the forced scenario.
        if (choice.matchedBy === 'when' || choice.matchedBy === 'rotation') plan.network = withScenarioDelay(plan.network, choice.scenario.delayMs);
      }
      outcome = await this.hold(plan.network, ctx.signal);
      if (outcome === 'closed') {
        reply = { status: 0, headers: {}, close: true };
      } else if (outcome === 'abandoned') {
        reply = { status: 499, headers: {}, abandoned: true };
      } else if (oauthReply !== undefined) {
        reply = oauthReply;
      } else if (publicContent !== undefined) {
        reply = this.finalize(publicContent, undefined, this.placeholders(ctx, undefined, {}));
      } else if ((match?.kind === 'none' || match?.kind === 'method') && this.proxyOn()) {
        reply = await this.proxyRequest(ctx);
      } else if (match?.kind === 'none') {
        const prefixed = mountPath(this.state.definition.basePath, ctx.path);
        const hint = prefixed !== ctx.path && this.state.router.match(ctx.method, prefixed).kind === 'found' ? `Did you mean ${prefixed}?` : undefined;
        reply = this.finalize(problemReply(404, { detail: `No endpoint for ${ctx.method} ${ctx.path}.${hint === undefined ? '' : ` ${hint}`}`, ...(hint === undefined ? {} : { extra: { hint } }) }), undefined, this.placeholders(ctx, undefined, {}));
      } else if (match?.kind === 'method') {
        reply = this.finalize(problemReply(405, { detail: `${ctx.method} is not allowed here.`, headers: { allow: match.allowed.join(', ') } }), undefined, this.placeholders(ctx, undefined, {}));
      } else if (match?.kind === 'found') {
        const { endpoint } = match.route;
        const values = this.placeholders(ctx, endpoint, match.params);
        ctx.values = values;
        const gate = this.faultGate(ctx, endpoint, plan.faults);
        if (endpoint.type === 'handler' && !this.folderTrust.allowed) {
          reply = untrustedFolder();
        } else if (gate.reply !== undefined) {
          reply = this.finalize(gate.reply, endpoint, values);
        } else {
          reply = this.finalize(await this.run(ctx, endpoint, values, choice ?? { matchedBy: 'normal' }, () => match.route.handler(ctx, match.params)), endpoint, values);
          if (Object.keys(gate.headers).length > 0) reply = { ...reply, headers: { ...reply.headers, ...gate.headers } };
          if (plan.faults.drop) {
            this.faultCounts.dropped += 1;
            reply = { ...reply, drop: true };
          }
        }
      } else {
        reply = problemReply(500, { detail: 'Unexpected server error.' });
      }
    } catch (error) {
      if (error instanceof PlaceholderError) {
        reply = problemReply(500, { detail: error.message });
      } else {
        this.options.logger?.error({ err: error instanceof Error ? error.message : String(error), method: ctx.method, path: ctx.path }, 'request failed');
        reply = problemReply(500, { detail: 'Unexpected server error.' });
      }
    }
    if (outcome === 'ok' && plan.network.downloadKbps !== undefined && reply.live !== true) reply = { ...reply, downloadKbps: plan.network.downloadKbps };
    const ms = Math.round(Number(process.hrtime.bigint() - started) / 1e6);
    const network = noteOf(plan.network, outcome === 'closed' ? 'closed' : 'done');
    this.noteDevice(ctx);
    const entry = this.requests.record(
      {
        method: ctx.method,
        url: redactUrl(ctx.url),
        status: reply.status,
        ms,
        scenario: reply.scenario,
        matchedBy: reply.matchedBy,
        missingHeaders: ctx.missingHeaders,
        requestIssues: ctx.requestIssues,
        network,
        reqHeaders: ctx.headers,
        reqBody: loggableBody(ctx),
        resBody: reply.body,
        resHeaders: reply.headers,
        operation: reply.operation,
        proxied: reply.proxied,
        source: ctx.source,
      },
      this.options.now(),
    );
    this.stats.record(endpointId, reply.status, ms, reply.operation);
    this.options.onRequest?.(entry, endpointId);
    return reply;
  }

  /** The devices heard from over the local network lately, the most recent first (`GET /devices/network`). */
  networkDeviceList(): NetworkDeviceList {
    return { devices: this.networkDevices.list(this.options.now()), windowMinutes: NETWORK_WINDOW_MINUTES };
  }

  /** Notes the device behind a request on a local engine's own port. Share-link and team traffic is not from the local network. */
  private noteDevice(ctx: RequestCtx): void {
    if (this.publicPrefix !== '' || ctx.source !== undefined) return;
    this.networkDevices.see(ctx.ip, ctx.headers['user-agent'], this.options.now());
  }

  /** Proxy mode is set and turned on (T17.H2). */
  private proxyOn(): boolean {
    return this.state.definition.proxy?.enabled === true;
  }

  /** Sends a request no endpoint answers to the proxy target. Only a local engine accepts an untrusted certificate. */
  private async proxyRequest(ctx: RequestCtx): Promise<Reply> {
    const proxy = this.state.definition.proxy;
    if (proxy === undefined) return problemReply(404, { detail: `No endpoint for ${ctx.method} ${ctx.path}.` });
    const { reply, response } = await forwardToTarget(ctx, proxy, this.outbound, this.outbound.allowPrivate);
    if (proxy.record && response !== undefined) this.recordings.add(ctx.method, ctx.path, response, this.options.now());
    return reply;
  }

  /** The rate limit, then the simulated failure. A reply here replaces the endpoint's; `headers` (the `RateLimit` ones) go on the endpoint's own answer. */
  private faultGate(ctx: RequestCtx, endpoint: Endpoint, faults: FaultPlan): { reply?: Reply; headers: Record<string, string> } {
    if (!faults.active) return { headers: {} };
    let headers: Record<string, string> = {};
    const limit = faults.rateLimit;
    if (limit !== undefined) {
      let who = 'all';
      if (limit.key === 'user') {
        this.auth.authenticate(ctx);
        who = ctx.user === undefined ? `ip:${ctx.ip ?? 'unknown'}` : `user:${String(ctx.user.id)}`;
      } else if (limit.key === 'ip') who = `ip:${ctx.ip ?? 'unknown'}`;
      const decision = this.limiter.hit(`${limit.scope}|${who}`, limit, this.options.now().getTime());
      headers = rateHeaders(decision, limit.perSeconds);
      if (!decision.allowed) {
        this.faultCounts.rateLimited += 1;
        return { headers, reply: problemReply(429, { title: 'Too Many Requests', detail: `Rate limit exceeded: ${String(limit.requests)} requests per ${String(limit.perSeconds)} seconds. Try again in ${headers['retry-after'] ?? '1'} seconds.`, headers }) };
      }
    }
    if (faults.fail) {
      this.faultCounts.failed += 1;
      return { headers, reply: faults.failureBody === undefined ? problemReply(faults.failureStatus, { detail: 'Simulated failure.', headers }) : jsonReply(faults.failureStatus, faults.failureBody, headers) };
    }
    void endpoint;
    return { headers };
  }

  /** The request log and the counts of a request that was refused before it was read (the `offline` fault). */
  recordOffline(method: string, url: string): void {
    this.faultCounts.offline += 1;
    const entry = this.requests.record({ method, url: redactUrl(url), status: 0, ms: 0, reqHeaders: {}, reqBody: undefined, resBody: undefined }, this.options.now());
    this.stats.record(undefined, 0, 0);
    this.options.onRequest?.(entry, undefined);
  }

  /** Waits the planned delay. The `timeout` plan ends in `closed`; a client that leaves meanwhile ends it early as `abandoned`. */
  private async hold(plan: NetworkPlan, signal?: AbortSignal): Promise<Held> {
    if (plan.delayMs <= 0) return 'ok';
    await this.options.sleep(plan.delayMs, signal);
    if (signal?.aborted === true) return 'abandoned';
    return plan.timeoutMs === undefined ? 'ok' : 'closed';
  }

  /** Auth, then the scenario chosen for the request (`chooseScenario`), then the endpoint itself. */
  private async run(ctx: RequestCtx, endpoint: Endpoint, values: PlaceholderContext, choice: ScenarioChoice, handle: () => Reply | Promise<Reply>): Promise<Reply> {
    if (endpoint.type === 'sse') ctx.live = true;
    if (endpoint.auth === 'bearer' && !this.options.authorize(ctx, endpoint)) {
      return notSignedIn(ctx);
    }
    // `placeholders` ran before the token was checked, so the user is added now.
    values.user = ctx.user;
    if ('unknown' in choice) {
      return problemReply(400, { detail: `Unknown scenario "${choice.name}". Available: ${this.scenarioNames(endpoint).join(', ')}.` });
    }
    if (!('scenario' in choice)) return { ...(await handle()), matchedBy: choice.matchedBy };
    const { name, scenario, matchedBy } = choice;
    ctx.scenario = name;
    const extra = cleanHeaders(scenario.headers, values);
    if (scenario.body !== undefined) {
      const expanded = this.bodyOf(scenario.body, values);
      const status = scenario.status ?? expanded.status ?? 200;
      return { ...jsonReply(status, expanded.body, { ...expanded.headers, ...extra }), scenario: name, matchedBy };
    }
    const status = scenario.status ?? 200;
    if (scenario.status !== undefined && scenario.status >= 400) {
      const failure = problemReply(status, { headers: extra });
      return { ...failure, scenario: name, matchedBy };
    }
    if (scenario.status !== undefined) return { status, headers: { ...extra }, scenario: name, matchedBy };
    return { ...(await handle()), scenario: name, matchedBy };
  }

  // ---- shared response shape

  /** The static endpoint's answer: its body (a template reference is expanded first), status and headers. */
  private staticReply(endpoint: Pick<StaticEndpoint, 'body' | 'status' | 'headers'>, values: PlaceholderContext): Reply {
    const expanded = endpoint.body === undefined ? { body: undefined } : this.bodyOf(endpoint.body, values);
    // A template's status applies when the endpoint leaves its own at the default (200).
    const status = endpoint.status === 200 && 'status' in expanded && expanded.status !== undefined ? expanded.status : endpoint.status;
    return {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8', ...('headers' in expanded ? expanded.headers : undefined), ...cleanHeaders(endpoint.headers, values) },
      ...(expanded.body === undefined ? {} : { body: expanded.body }),
    };
  }

  /** A body from the definition: a template reference is expanded, anything else has its placeholders filled. */
  private bodyOf(body: unknown, values: PlaceholderContext): { body: unknown; status?: number; headers?: Record<string, string> } {
    return isTemplateRef(body) ? expandTemplate(body, this.state.definition.responseTemplates, values) : { body: fill(body, values) };
  }

  /** What the placeholders of one request can see. `user` is set after the token check. */
  private placeholders(ctx: RequestCtx, endpoint: Endpoint | undefined, params: Params): PlaceholderContext {
    const test = ctx.plan?.testMode === true;
    const seq = endpoint === undefined ? 0 : this.nextSequence(endpoint.id);
    const rng = new Rng(test ? `${TEST_MODE_SEED}:${endpoint?.id ?? ''}:${String(seq)}` : `${requestSeed(this.seed, ctx.plan?.requestId ?? 0)}:values`);
    let parsed: { value: unknown } | undefined;
    return {
      params,
      query: ctx.query,
      headers: ctx.headers,
      body: (): unknown => {
        parsed ??= { value: requestJson(ctx) };
        return parsed.value;
      },
      user: ctx.user,
      now: () => (test ? this.testClock : this.options.now()),
      uuid: () => (test ? seededUuid(rng) : randomUUID()),
      seq: () => seq,
      rng,
      origin: ctx.origin,
      prefix: this.publicPrefix,
    };
  }

  private nextSequence(endpointId: string): number {
    const next = (this.sequences.get(endpointId) ?? 0) + 1;
    this.sequences.set(endpointId, next);
    return next;
  }

  /** Starts every endpoint's `{{seq}}` again at 1 (a new test session). */
  resetSequences(): void {
    this.sequences.clear();
  }

  /**
   * The last step of every answer: the backend's error format for errors the engine made, the success wrapper for JSON
   * success answers, and the common headers (the backend's, then the endpoint's, then the answer's own).
   */
  private finalize(reply: Reply, endpoint: Endpoint | undefined, values: PlaceholderContext): Reply {
    const definition = this.state.definition;
    let out = reply;
    if (reply.problem === true) {
      const body = isObject(reply.body) ? reply.body : {};
      const custom = errorBody(definition, { status: reply.status, message: String(body.message ?? body.detail ?? body.title ?? ''), errors: Array.isArray(body.errors) ? body.errors : [] }, values);
      if (custom !== undefined) {
        const { problem: _problem, ...rest } = reply;
        out = { ...rest, body: custom, headers: { ...reply.headers, 'content-type': 'application/json; charset=utf-8' } };
      }
    } else if (endpoint !== undefined && isWrappable(reply)) {
      const wrapper = wrapperOf(definition, endpoint);
      if (wrapper !== undefined) out = { ...reply, body: wrapBody(wrapper, reply.body, values) };
    }
    const common = { ...cleanHeaders(definition.responses?.headers, values), ...cleanHeaders(endpoint?.headers, values) };
    return Object.keys(common).length === 0 ? out : { ...out, headers: { ...common, ...out.headers } };
  }
}

/** The raw bytes of a request body, up to `max`; a longer one is drained (not kept) and reported as too large. */
function readRaw(req: NodeJS.ReadableStream, max: number): Promise<{ ok: true; bytes: Buffer } | { ok: false }> {
  return new Promise((done) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= max) chunks.push(chunk);
      // A body far beyond the limit is cut off instead of being read to the end.
      else if (size > max * 16) (req as unknown as { destroy?: () => void }).destroy?.();
    });
    req.on('end', () => done(size > max ? { ok: false } : { ok: true, bytes: Buffer.concat(chunks) }));
    req.on('error', () => done({ ok: false }));
  });
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A 2xx answer with a JSON body the engine holds (not a file, a stream or raw text). */
function isWrappable(reply: Reply): boolean {
  return reply.status >= 200 && reply.status < 300 && reply.body !== undefined && reply.raw === undefined && reply.file === undefined && reply.stream === undefined && /json/i.test(reply.headers['content-type'] ?? '');
}

/** The parsed JSON body of a request, or `undefined` when there is none or it is not JSON. */
function requestJson(ctx: RequestCtx): unknown {
  if (ctx.bodyText.trim() === '' || !/json/i.test(String(ctx.headers['content-type'] ?? ''))) return undefined;
  try {
    return JSON.parse(ctx.bodyText) as unknown;
  } catch {
    return undefined;
  }
}

/** A version 4 UUID from the seeded generator (test mode). */
function seededUuid(rng: Rng): string {
  return `${rng.hex(8)}-${rng.hex(4)}-4${rng.hex(3)}-a${rng.hex(3)}-${rng.hex(12)}`;
}

function seedRows(dir: string, collection: Collection): Record<string, unknown>[] {
  if (collection.seed === undefined) return [];
  return typeof collection.seed === 'string' ? readSeedFile(dir, collection.seed) : collection.seed;
}
