import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { BRAND } from './brand.ts';
import { snapshotStream } from './snapshot.ts';
import { buildTestSnapshot, testSnapshotReply } from './test-snapshot.ts';
import { createAdminServer, errorReply } from './admin.ts';
import type { AdminAccess } from './roles.ts';
import { docsHandler } from './docs.ts';
import { Engine, type EngineOptions } from './engine.ts';
import { openBackend } from './folder.ts';
import { checkContract, readOpenApiInside, requireDocument } from './contract.ts';
import { jsonReply, problemReply, readJson } from './http.ts';
import { createEngineLog, RequestFiles } from './logs.ts';
import { Manager } from './manager.ts';
import { adminRealtimeRoutes } from './admin-realtime.ts';
import { adminWebhookRoutes } from './admin-webhooks.ts';
import { adminInboxRoutes } from './admin-inbox.ts';
import { adminPushRoutes } from './admin-push.ts';
import { adminOauthRoutes } from './admin-oauth.ts';
import { adminImportRoutes } from './import/admin-import.ts';
import { adminMcpRoutes } from './admin-mcp.ts';
import { adminSnapshotRoutes } from './admin-snapshots.ts';
import { adminExpectationRoutes } from './admin-expectations.ts';
import { adminRunnerRoutes } from './admin-runner.ts';
import { LiveClients } from './runner/live.ts';
import { SnapshotShelf } from './snapshots.ts';
import { buildOpenApi } from './openapi.ts';
import { generateTypes, TYPES_FILE_NAME } from './types-gen.ts';
import type { GeneratedTypes } from './shared/admin-api.ts';
import { buildPostmanCollection, checkBaseUrl, postmanFileName } from './export/postman.ts';
import { certsDirOf, closeServer, createPublicHandler, createPublicServer, createUpgradeHandler, listenOn, publicHost, readTls, type PublicHandler, type UpgradeHandler } from './server.ts';
import type { Stats } from './shared/admin-api.ts';
import { corsFor } from './cors.ts';
import { adminShareRoutes } from './share/admin-routes.ts';
import { CloudflaredProvider } from './share/cloudflared.ts';
import { ShareManager } from './share/manager.ts';
import type { ShareProvider } from './share/provider.ts';
import type { TeamRelaySettings } from './share/team-relay.ts';
import { httpAdminClient } from './mcp/admin-client.ts';
import { mcpHomeDir, readOrCreateToken, recordRunning } from './mcp/home.ts';
import { AgentActivity } from './mcp/activity.ts';
import { BatchTracker } from './mcp/batch.ts';
import { AgentRegistry, McpConnections } from './mcp/agents.ts';
import { createMcpListener, MCP_PATH } from './mcp/http.ts';
import { permissionsFor, readMcpSettings, type McpProfile } from './mcp/permissions.ts';

export interface StartOptions extends EngineOptions {
  /** Overrides `port` of backend.json. `0` picks a free port (tests). */
  port?: number;
  /** Defaults to `0.0.0.0`, so phones on the LAN can reach the API. */
  host?: string;
  /** Overrides `https` of backend.json. */
  https?: boolean;
  /** Port of the admin listener on 127.0.0.1. Defaults to a random free one. */
  adminPort?: number;
  /**
   * Open the admin listener on 127.0.0.1 (default true). The web hub passes `false`: it serves the admin API itself,
   * behind its own sign-in, through `handleAdmin`, so the backend opens no second port.
   */
  adminListener?: boolean;
  /**
   * Team server: no public port. The server routes `/b/<id>/...` to `handlePublic` and the URLs and OpenAPI the backend
   * hands out carry that prefix.
   */
  mounted?: { prefix: string };
  /** Checks the access key of a backend with `publicAccess: "key"` (the team server passes its key store). */
  accessKey?: (key: string | undefined) => boolean;
  /**
   * URL imports. `allowPrivate` lets the engine fetch addresses on private networks. It defaults to true, except for a
   * backend mounted by a team server (`mounted`), where it protects the server from being used to reach its own network.
   */
  importUrls?: { allowPrivate?: boolean };
  /** Watch backend.json for edits (default true). */
  watch?: boolean;
  /** Request log file limits (tests lower them). */
  logLimits?: { keepDays?: number; maxBytes?: number };
  /** Milliseconds to wait after a file change before reloading (default 200). */
  debounceMs?: number;
  /** Opens the share link's tunnel (ADR-019). Defaults to Cloudflare quick tunnels through a `cloudflared` on the PATH. */
  shareProvider?: ShareProvider;
  /** Makes the provider of a team link from its settings (tests pass a stand-in). Defaults to the team relay. */
  shareRelay?: (settings: TeamRelaySettings) => ShareProvider;
  /**
   * Serve MCP (ADR-022) on its own listener on 127.0.0.1. Off unless given; `serve` turns it on. `dir` is the MCP home
   * (the token and the records the `mcp` command reads, default `~/.tempo-local-backend/mcp`); `port` defaults to the
   * port of the last run, else a free one. A backend mounted by a team server or without an admin listener has none.
   */
  mcp?: McpOptions;
}

export interface RunningBackend {
  readonly engine: Engine;
  readonly manager: Manager;
  /** The admin listener, loopback only. The token is for the app that started this process. `port` is 0 without a listener. */
  readonly admin: { host: '127.0.0.1'; port: number; token: string };
  /** Serves one already authenticated admin request (`/__admin/...`). For the web hub, which does its own sign-in. */
  readonly handleAdmin: (req: IncomingMessage, res: ServerResponse, access?: AdminAccess) => Promise<void>;
  /** Every admin route as `METHOD pattern` (and `GET /events`), for the role table check. */
  readonly adminRoutes: string[];
  readonly publicServer: Server;
  /** The backend's share link (ADR-019); it stops with the backend. */
  readonly shares: ShareManager;
  /** Answers one public request (the same code the public server runs); the team server calls it for `/b/<id>`. */
  readonly handlePublic: PublicHandler;
  /** Answers one HTTP Upgrade (a WebSocket); the team server calls it for `/b/<id>` and `/s/<id>`. */
  readonly handleUpgrade: UpgradeHandler;
  readonly scheme: 'http' | 'https';
  readonly port: number;
  /** Set when HTTPS was wanted but there is no certificate, so the server fell back to HTTP. */
  readonly notice?: string;
  /** The MCP endpoint (ADR-022), when `mcp` was asked for. */
  readonly mcp?: { url: string };
  stop(): Promise<void>;
}

/** Opens a backend folder and serves it. */
export async function startBackend(dir: string, options: StartOptions = {}): Promise<RunningBackend> {
  const folder = openBackend(dir);
  const engineLog = createEngineLog(join(folder.dataDir, 'logs'));
  const files = new RequestFiles({ dir: join(folder.dataDir, 'logs'), ...(options.logLimits ?? {}) });
  // Fixed test tokens only for a test-mode engine on a loopback listener that no team server mounts.
  const loopback = options.host === '127.0.0.1' || options.host === '::1' || options.host === 'localhost';
  const testTokens = options.testMode === true && options.mounted === undefined && loopback ? options.testTokens : undefined;
  const engine = Engine.start(folder, {
    ...options,
    ...(testTokens === undefined ? { testTokens: undefined } : { testTokens }),
    // A team server must not be usable to reach the network it runs in (SSRF): the same switch as URL imports.
    outbound: { allowPrivate: options.importUrls?.allowPrivate ?? options.mounted === undefined, requireHttps: !(options.importUrls?.allowPrivate ?? options.mounted === undefined), ...options.outbound },
    ...(options.mounted === undefined ? {} : { publicPrefix: options.mounted.prefix }),
    logger: engineLog.logger,
    onRequest: (entry, endpointId) => {
      files.append(entry);
      options.onRequest?.(entry, endpointId);
    },
  });
  engineLog.logger.info({ backend: engine.definition.name }, 'engine started');
  const wantsHttps = options.https ?? engine.definition.https;
  const tls = wantsHttps ? readTls(certsDirOf(engine)) : undefined;
  const notice = wantsHttps && tls === undefined ? `No certificate in .data/certs: serving HTTP. Create one with \`${BRAND.packages.cliUsageName} certs <dir>\`.` : undefined;
  const manager = new Manager(engine, {
    ...(options.watch === undefined ? {} : { watch: options.watch }),
    ...(options.debounceMs === undefined ? {} : { debounceMs: options.debounceMs }),
    onProblem: (message, fields) => engineLog.logger.warn(fields ?? {}, message),
  });
  const publicOptions = options.accessKey === undefined ? {} : { accessKey: options.accessKey };
  const publicServer = createPublicServer(engine, docsHandler(engine), tls, publicOptions);
  const handlePublic = createPublicHandler(engine, docsHandler(engine), publicOptions);
  const handleUpgrade = createUpgradeHandler(engine, publicOptions);
  const engineNow = options.now;
  // The share link answers with the same public handler, which also lets the link's own origin through CORS.
  const shares: ShareManager = new ShareManager({
    provider: options.shareProvider ?? new CloudflaredProvider(),
    ...(options.shareRelay === undefined ? {} : { relay: options.shareRelay }),
    handle: createPublicHandler(engine, docsHandler(engine), { ...publicOptions, corsOrigins: () => shares.origins() }),
    ...(engineNow === undefined ? {} : { now: () => engineNow().getTime() }),
    corsHeaders: (req) => corsFor(engine.definition.cors, req.method ?? 'GET', req.headers, shares.origins()).headers,
    ...(options.mounted === undefined ? {} : { unavailable: 'A backend on a team server is already reachable through the server, so it has no share link.' }),
  });
  // The Local environment's baseUrl: this backend's own address, known once the public server listens.
  let localBaseUrl = engine.publicPrefix;
  // The runner's live connections (WebSocket, SSE); closed when the backend stops.
  const live = new LiveClients(engine.outbound);
  let mcp: RunningMcp | undefined;
  // Opens the MCP listener; set once the admin listener is up, when this backend may serve MCP.
  let openMcp: (() => Promise<void>) | undefined;
  const mcpHome = options.mcp !== undefined && options.mounted === undefined && options.adminListener !== false ? (options.mcp.dir ?? mcpHomeDir()) : undefined;
  const agentActivity = new AgentActivity();
  const agents = mcpHome === undefined ? undefined : new AgentRegistry(mcpHome);
  const connections = new McpConnections();
  const adminServer = createAdminServer(manager, {
    routes: [
      {
        method: 'GET',
        pattern: '/stats',
        handler: () => {
          const collections = Object.fromEntries(engine.definition.collections.map((collection) => [collection.name, engine.store.count(collection.name)]));
          return jsonReply(200, { ...engine.stats.snapshot(), collections, faults: engine.faultCounts } satisfies Stats);
        },
      },
      {
        // Body: an OpenAPI document (JSON), or `{ "path": "openapi.json" }` naming a JSON file inside the backend folder.
        method: 'POST',
        pattern: '/contract-check',
        handler: (ctx) => {
          const body = readJson(ctx);
          if (!body.ok) return body.reply;
          try {
            const value = body.value;
            const isPath = typeof value === 'object' && value !== null && !('paths' in value) && 'path' in value;
            if (isPath && typeof (value as { path: unknown }).path !== 'string') return problemReply(400, { detail: 'path must be text.' });
            const document = isPath ? readOpenApiInside(engine.folder.dir, (value as { path: string }).path) : requireDocument(value);
            return jsonReply(200, checkContract(engine.definition, document));
          } catch (error) {
            return errorReply(error);
          }
        },
      },
      {
        // The snapshot zip, streamed: definitions, handlers, seed, a consistent database copy and media. Never secrets or certs.
        method: 'GET',
        pattern: '/snapshot',
        handler: () => ({
          status: 200,
          headers: { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="backend-snapshot.zip"', 'cache-control': 'no-store' },
          stream: snapshotStream({ dir: engine.folder.dir, db: engine.store.db }),
        }),
      },
      {
        // The test snapshot (JSON): definition, seed, handlers, data and small media. Never secrets, app users or sessions.
        method: 'GET',
        pattern: '/test-snapshot',
        handler: (ctx) => testSnapshotReply(() => buildTestSnapshot({ dir: engine.folder.dir, db: engine.store.db, collections: engine.definition.collections.map((collection) => collection.name) }), ctx.headers['if-none-match']),
      },
      ...adminSnapshotRoutes(new SnapshotShelf(manager), errorReply),
      ...adminExpectationRoutes(engine),
      ...adminRunnerRoutes(engine, { baseUrl: () => localBaseUrl, manager, errorReply, live }),
      ...adminRealtimeRoutes(engine),
      ...adminWebhookRoutes(engine, manager, errorReply),
      ...adminInboxRoutes(engine),
      ...adminPushRoutes(engine),
      ...adminOauthRoutes(engine, manager, errorReply),
      ...adminImportRoutes(manager, { allowPrivate: options.importUrls?.allowPrivate ?? options.mounted === undefined }),
      ...adminShareRoutes(shares, errorReply),
      ...adminMcpRoutes(
        {
          home: mcpHome,
          unavailable: options.mounted === undefined ? 'MCP was turned off when this backend started.' : 'A backend on a team server does not serve MCP.',
          dir: engine.folder.dir,
          url: () => mcp?.url ?? null,
          apply: async (settings) => {
            if (settings.enabled) await openMcp?.();
            else if (mcp !== undefined) {
              const closing = mcp;
              mcp = undefined;
              closing.forget();
              await closeServer(closing.server);
            }
          },
          activity: agentActivity,
          ...(agents === undefined ? {} : { agents }),
          connections,
        },
        errorReply,
      ),
      { method: 'GET', pattern: '/openapi', handler: () => jsonReply(200, buildOpenApi(engine.definition, { prefix: engine.publicPrefix })) },
      { method: 'GET', pattern: '/types', handler: () => jsonReply(200, { fileName: TYPES_FILE_NAME, text: generateTypes(engine.definition) } satisfies GeneratedTypes) },
      {
        // T17.H5: the backend as a Postman collection. `origin` (a team server's own address, which the engine can't know)
        // turns the relative mount path into an address Postman can call.
        method: 'GET',
        pattern: '/export/postman',
        handler: (ctx) => {
          const origin = ctx.query.get('origin');
          const checked = origin === null ? '' : checkBaseUrl(origin);
          if (checked === undefined) return problemReply(400, { detail: 'origin must be an http: or https: address without a user name, query or fragment.' });
          const base = /^https?:/.test(localBaseUrl) ? localBaseUrl : `${checked}${localBaseUrl}`;
          const collection = buildPostmanCollection(engine.definition, { baseUrl: `${base}${engine.definition.basePath ?? ''}`, prefix: engine.publicPrefix });
          return jsonReply(200, collection, { 'content-disposition': `attachment; filename="${postmanFileName(engine.definition.name)}"` });
        },
      },
    ],
  });
  try {
    const port = options.mounted === undefined ? await listenOn(publicServer, options.port ?? engine.definition.port, options.host ?? publicHost(engine.definition)) : 0;
    const adminPort = options.adminListener === false ? 0 : await listenOn(adminServer.server, options.adminPort ?? 0, '127.0.0.1');
    if (options.mcp !== undefined && mcpHome !== undefined && adminPort !== 0) {
      const mcpOptions = options.mcp;
      const backend = { ...(agents === undefined ? {} : { agents }), connections, adminPort, adminToken: adminServer.token, dataDir: folder.dataDir, name: engine.definition.name, dir: engine.folder.dir, baseUrl: `${tls === undefined ? 'http' : 'https'}://127.0.0.1:${String(port)}` };
      openMcp = async (): Promise<void> => {
        mcp ??= await startMcp(mcpOptions, backend);
      };
      if (readMcpSettings(mcpHome).enabled) await openMcp();
    }
    if (options.mounted === undefined) localBaseUrl = `${tls === undefined ? 'http' : 'https'}://127.0.0.1:${String(port)}`;
    manager.startWatching();
    let stopping: Promise<void> | undefined;
    return {
      engine,
      manager,
      admin: { host: '127.0.0.1', port: adminPort, token: adminServer.token },
      handleAdmin: adminServer.handle,
      adminRoutes: ['GET /events', ...adminServer.routes.map((route) => `${route.method} ${route.pattern}`)],
      publicServer,
      shares,
      handlePublic,
      handleUpgrade,
      scheme: tls === undefined ? 'http' : 'https',
      port,
      ...(notice === undefined ? {} : { notice }),
      ...(mcp === undefined ? {} : { mcp: { url: mcp.url } }),
      /** Stops both listeners and closes the database and logs. Safe to call twice. */
      stop(): Promise<void> {
        stopping ??= (async (): Promise<void> => {
          manager.stopWatching();
          await shares.close();
          live.closeAll();
          engine.realtime.closeAll();
          mcp?.forget();
          await Promise.all([closeServer(publicServer), closeServer(adminServer.server), ...(mcp === undefined ? [] : [closeServer(mcp.server)])]);
          engine.close();
          files.close();
          engineLog.close();
        })();
        return stopping;
      },
    };
  } catch (error) {
    mcp?.forget();
    mcp?.server.close();
    manager.stopWatching();
    live.closeAll();
    publicServer.close();
    adminServer.server.close();
    engine.close();
    files.close();
    engineLog.close();
    throw error;
  }
}

/** MCP settings of `startBackend` (ADR-022). */
export interface McpOptions {
  dir?: string;
  port?: number;
  /** Replaces the profile saved in the MCP home's settings.json. */
  profile?: McpProfile;
  /** Turned off on top of the tools settings.json turns off. */
  disableTools?: readonly string[];
}

interface RunningMcp {
  server: Server;
  url: string;
  /** Removes the record the `mcp` command finds this backend by. */
  forget: () => void;
}

/**
 * Opens the MCP listener (ADR-022) and writes the record the `mcp` command attaches by. The port of the last run is tried
 * first, so a client configured with the HTTP address keeps working; when it is taken a free port is used.
 */
async function startMcp(options: McpOptions, backend: { agents?: AgentRegistry; connections: McpConnections; adminPort: number; adminToken: string; dataDir: string; name: string; dir: string; baseUrl: string }): Promise<RunningMcp> {
  const home = options.dir ?? mcpHomeDir();
  const portFile = join(backend.dataDir, 'mcp-port');
  const api = httpAdminClient(`http://127.0.0.1:${String(backend.adminPort)}`, backend.adminToken);
  const permissions = (): ReturnType<typeof permissionsFor> => {
    const settings = readMcpSettings(home);
    return permissionsFor(options.profile ?? settings.profile, [...settings.disabledTools, ...(options.disableTools ?? [])]);
  };
  const server = createMcpListener({ context: { api, batches: new BatchTracker(), baseUrl: backend.baseUrl, dir: backend.dir, home }, token: readOrCreateToken(home), permissions, ...(backend.agents === undefined ? {} : { agents: backend.agents }), connections: backend.connections });
  const last = Number(readTextOr(portFile).trim());
  let port: number;
  if (options.port !== undefined) port = await listenOn(server, options.port, '127.0.0.1');
  else {
    try {
      port = await listenOn(server, Number.isInteger(last) && last > 0 && last <= 65_535 ? last : 0, '127.0.0.1');
    } catch {
      port = await listenOn(server, 0, '127.0.0.1');
    }
  }
  try {
    writeFileSync(portFile, `${String(port)}\n`);
  } catch {
    // The next run picks a free port again.
  }
  const url = `http://127.0.0.1:${String(port)}${MCP_PATH}`;
  const forget = recordRunning(home, { name: backend.name, dir: backend.dir, url, pid: process.pid, startedAt: new Date().toISOString() });
  return { server, url, forget };
}

function readTextOr(file: string): string {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}
