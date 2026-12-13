import type { AdminRoute } from './admin.ts';
import type { Engine } from './engine.ts';
import type { Manager } from './manager.ts';
import { jsonReply, problemReply, readJson, type Reply, type RequestCtx } from './http.ts';
import { generateCode } from './runner/codegen.ts';
import { parseChecksInput, runChecks } from './runner/checks.ts';
import { junitReport, parseReport, parseRun, runCollection } from './runner/collection.ts';
import { cookieJarIn } from './runner/cookies.ts';
import { CurlError, parseCurl } from './runner/curl.ts';
import { GraphqlSchemaUnreadable, introspectionRequest, schemaFromResponse } from './runner/graphql.ts';
import { RunnerFileConflict, RunnerFileNotFound, RunnerFiles, SENSITIVE_HEADER } from './runner/files.ts';
import { LiveLimit, LiveNotFound, parseLiveOpen, type LiveClients } from './runner/live.ts';
import { bodySchemaOf } from './runner/body-schema.ts';
import { sameServer, tokenActionOf, tokensOf } from './runner/local-token.ts';
import { OauthRunnerError } from './oauth.ts';
import { CODE_TARGETS, parseRunnerRequest } from './runner/request.ts';
import { endpointFor, parseSaveScenario, scenarioFromResponse } from './runner/save-scenario.ts';
import { prepareSend, RunnerNetworkError, RunnerSendError, sendInProcess, sendOverNetwork } from './runner/send.ts';
import type { CodeTarget, CurlParse, GeneratedCode, RunnerEnvironment, RunnerChecksOutcome, RunnerCookieList, RunnerExampleSaved, RunnerFolder, RunnerFolderSettings, RunnerBodySchema, RunnerGraphqlSchema, RunnerInherited, RunnerHistoryEntry, RunnerJunit, RunnerLiveMessage, RunnerLiveRead, RunnerLiveSession, RunnerOauthToken, RunnerRequest, RunnerResponse, RunnerRunReport, RunnerSavedScenario, RunnerTree, SavedRequest } from './shared/admin-api.ts';

const HIDDEN = '[REDACTED]';

/**
 * A copy of a runner body for the audit, with what may carry a credential hidden: the values of sensitive headers (of a
 * request, or of a response saved as a scenario), of `variables`, and of an environment's secret variables. For the audit only.
 */
export function runnerAuditBody(route: string, body: unknown): unknown {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return body;
  const copy = structuredClone(body) as Record<string, unknown>;
  if (route.startsWith('PUT /runner/environments/') && Array.isArray(copy.variables)) {
    copy.variables = copy.variables.map((variable: unknown) => (typeof variable === 'object' && variable !== null && (variable as { secret?: unknown }).secret === true && 'value' in variable ? { ...variable, value: HIDDEN } : variable));
  }
  // A request's headers, and the headers of a response saved as a scenario or an example.
  for (const part of [copy.request, copy.response, route.startsWith('PUT /runner/example') ? copy : undefined]) {
    if (typeof part === 'object' && part !== null && Array.isArray((part as { headers?: unknown }).headers)) {
      const headers = (part as { headers: unknown[] }).headers;
      (part as { headers: unknown[] }).headers = headers.map((header) => (typeof header === 'object' && header !== null && typeof (header as { name?: unknown }).name === 'string' && SENSITIVE_HEADER.test((header as { name: string }).name) ? { ...header, value: HIDDEN } : header));
    }
  }
  if (typeof copy.variables === 'object' && copy.variables !== null && !Array.isArray(copy.variables)) copy.variables = Object.fromEntries(Object.keys(copy.variables).map((name) => [name, HIDDEN]));
  return copy;
}

/** Turns what the runner's files throw into problem+json; anything else is thrown again. */
function errorReply(error: unknown): Reply {
  if (error instanceof RunnerSendError) return problemReply(400, { detail: error.message });
  if (error instanceof RunnerFileNotFound) return problemReply(404, { detail: error.message });
  if (error instanceof RunnerFileConflict) return problemReply(409, { detail: error.message, ...(error.confirmRequired ? { extra: { confirmRequired: true } } : {}) });
  if (error instanceof RunnerNetworkError) return problemReply(502, { detail: error.message });
  if (error instanceof LiveNotFound) return problemReply(404, { detail: error.message });
  if (error instanceof LiveLimit) return problemReply(409, { detail: error.message });
  throw error;
}

function fileReply(run: () => Reply): Reply {
  try {
    return run();
  } catch (error) {
    return errorReply(error);
  }
}

const withJson = (ctx: RequestCtx, run: (value: unknown) => Reply): Reply => {
  const parsed = readJson(ctx);
  return parsed.ok ? fileReply(() => run(parsed.value)) : parsed.reply;
};

const isTarget = (value: unknown): value is CodeTarget => typeof value === 'string' && (CODE_TARGETS as readonly string[]).includes(value);

/**
 * The request runner. Its text tools (T17.E4) read a pasted cURL command into a request and write a request as code for
 * the Code sheet; they only transform text, so any role can use them. Sending (T17.E2) goes from the engine, so CORS does
 * not apply: a local engine sends to any URL, and a team server only to this backend's own API, answered in process, so
 * the server cannot be used to reach other addresses.
 */
export function adminRunnerRoutes(engine: Engine, options: { baseUrl: () => string; manager: Manager; errorReply: (error: unknown) => Reply; live?: LiveClients }): AdminRoute[] {
  const files = new RunnerFiles({ dir: engine.folder.dir, dataDir: engine.folder.dataDir, secrets: engine.secrets, baseUrl: options.baseUrl });
  const local = engine.publicPrefix === '';
  /** After a send to this backend's own login, refresh or logout: keeps or forgets `Local`'s `{{token}}` (T17.E1). */
  const keepLocalToken = (request: RunnerRequest, response: RunnerResponse): RunnerResponse['localToken'] => {
    const action = tokenActionOf(engine.definition, request, options.baseUrl());
    if (action === undefined || response.status < 200 || response.status >= 300) return undefined;
    try {
      if (action === 'logout') {
        if (Object.keys(files.localTokens()).length === 0) return undefined;
        files.setLocalTokens(undefined);
        return 'cleared';
      }
      const tokens = tokensOf(response);
      if (tokens === undefined) return undefined;
      files.setLocalTokens(tokens);
      return 'saved';
    } catch {
      return 'failed';
    }
  };
  /**
   * `{{$appUser:<login>}}` ("Act as app user", T17.E2): a fresh access token for this backend's user, as the admin
   * "Log in as" issues. A local engine sends it only to its own server; a team server sends only to itself anyway.
   */
  const appUser = (login: string, url: string): string => {
    if (local) {
      let own = false;
      try {
        own = sameServer(new URL(url), new URL(options.baseUrl()));
      } catch {
        own = false;
      }
      if (!own) throw new RunnerSendError(`{{$appUser:${login}}} is a token for this backend, so it only goes to its own address (${options.baseUrl()}).`);
    }
    const user = engine.auth.accounts.byLogin(login);
    if (user === undefined) throw new RunnerSendError(`No app user "${login}".`);
    if (user.disabled) throw new RunnerSendError(`The app user "${login}" is disabled.`);
    return engine.auth.accessTokenFor(user).accessToken;
  };
  /** The cookie jar: a local engine's sends keep and send cookies as a browser would. A team server keeps none. */
  const jar = local ? cookieJarIn(engine.folder.dataDir) : undefined;
  const live = local ? options.live : undefined;
  /** Live connections run on a local engine only: a team server would hold sockets to any address for anyone. */
  const withLive = (run: (clients: LiveClients) => Reply | Promise<Reply>): Reply | Promise<Reply> => (live === undefined ? problemReply(400, { detail: 'Live connections (WebSocket and event streams) run on a local engine only.' }) : run(live));
  return [
    {
      method: 'POST',
      pattern: '/runner/parse-curl',
      handler: (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        const command = typeof parsed.value === 'object' && parsed.value !== null ? (parsed.value as { command?: unknown }).command : undefined;
        if (typeof command !== 'string' || command.trim() === '') return problemReply(400, { detail: 'Send { "command": "curl …" }.' });
        try {
          return jsonReply(200, parseCurl(command) satisfies CurlParse);
        } catch (error) {
          if (error instanceof CurlError) return problemReply(400, { detail: error.message });
          throw error;
        }
      },
    },
    {
      method: 'POST',
      pattern: '/runner/code',
      handler: (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        const input = typeof parsed.value === 'object' && parsed.value !== null ? (parsed.value as { request?: unknown; target?: unknown }) : {};
        if (!isTarget(input.target)) return problemReply(400, { detail: `"target" is one of ${CODE_TARGETS.join(', ')}.` });
        const request = parseRunnerRequest(input.request);
        if (!request.ok) return problemReply(400, { detail: `Invalid request: ${request.problems.join('; ')}` });
        try {
          return jsonReply(200, generateCode(request.request, input.target) satisfies GeneratedCode);
        } catch (error) {
          return errorReply(error);
        }
      },
    },
    {
      method: 'POST',
      pattern: '/runner/send',
      handler: async (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        let prepared: ReturnType<typeof prepareSend>;
        try {
          prepared = prepareSend(parsed.value, (name) => files.values(name), (path) => files.inherited(path, 'request'), (name) => files.environmentDefaults(name), appUser);
        } catch (error) {
          if (error instanceof RunnerSendError) return problemReply(400, { detail: error.message });
          throw error;
        }
        const { request, settings, written, environment } = prepared;
        const entry: RunnerHistoryEntry = { at: new Date().toISOString(), request: written, ...(environment === undefined ? {} : { environment }) };
        try {
          const response: RunnerResponse = local ? await sendOverNetwork(request, settings, engine.outbound, jar, files.bodyFiles) : await sendInProcess(engine, request);
          if (local) {
            files.record({ ...entry, status: response.status, totalMs: response.timing.totalMs, size: response.size });
            const localToken = keepLocalToken(request, response);
            if (localToken !== undefined) response.localToken = localToken;
          }
          return jsonReply(200, response satisfies RunnerResponse);
        } catch (error) {
          if (error instanceof RunnerSendError) return problemReply(400, { detail: error.message });
          if (error instanceof RunnerNetworkError) {
            if (local) files.record({ ...entry, error: error.message });
            return problemReply(502, { detail: error.message });
          }
          throw error;
        }
      },
    },
    {
      // GraphQL schema fetch (T17.E7): the introspection query sent to the request's URL with its headers, as /runner/send
      // sends it. The answer is the schema as SDL and the fields of its root types. It adds nothing to the history.
      method: 'POST',
      pattern: '/runner/graphql-schema',
      handler: async (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        const input = typeof parsed.value === 'object' && parsed.value !== null && !Array.isArray(parsed.value) ? (parsed.value as Record<string, unknown>) : {};
        const given = parseRunnerRequest(input.request);
        if (!given.ok) return problemReply(400, { detail: `Invalid request: ${given.problems.join('; ')}` });
        try {
          const { request, settings } = prepareSend({ ...input, request: introspectionRequest(given.request) }, (name) => files.values(name), (path) => files.inherited(path, 'request'), (name) => files.environmentDefaults(name), appUser);
          const response = local ? await sendOverNetwork(request, settings, engine.outbound) : await sendInProcess(engine, request);
          return jsonReply(200, schemaFromResponse(response) satisfies RunnerGraphqlSchema);
        } catch (error) {
          if (error instanceof GraphqlSchemaUnreadable) return problemReply(422, { detail: error.message });
          if (error instanceof RunnerNetworkError) return problemReply(502, { detail: error.message });
          return errorReply(error);
        }
      },
    },
    {
      method: 'POST',
      pattern: '/runner/body-schema',
      handler: (ctx) =>
        withJson(ctx, (value) => {
          const input = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
          const given = parseRunnerRequest(input.request);
          if (!given.ok) return problemReply(400, { detail: `Invalid request: ${given.problems.join('; ')}` });
          let filled: RunnerRequest;
          try {
            // An app user's token doesn't change which endpoint the request reaches, so none is issued here.
            filled = prepareSend({ ...input, request: given.request }, (name) => files.values(name), (path) => files.inherited(path, 'request'), undefined, () => 'token').request;
          } catch {
            // A variable with no value yet: no hint until it has one.
            return jsonReply(200, {} satisfies RunnerBodySchema);
          }
          return jsonReply(200, bodySchemaOf(engine.definition, filled, options.baseUrl()) satisfies RunnerBodySchema);
        }),
    },
    {
      // OAuth2 against this backend's own provider (T17.E2): a sign-in as the chosen app user, its tokens kept as Local's
      // {{token}} and {{refreshToken}}, so a request with `Bearer {{token}}` sends as that user.
      method: 'POST',
      pattern: '/runner/oauth2-token',
      handler: (ctx) => {
        if (!local) return problemReply(400, { detail: 'OAuth2 sign-in from requests runs on a local engine only.' });
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        const input = typeof parsed.value === 'object' && parsed.value !== null ? (parsed.value as { client?: unknown; user?: unknown; scope?: unknown }) : {};
        if (typeof input.client !== 'string' || input.client === '') return problemReply(400, { detail: '"client" is the id of one of this backend\'s OAuth clients.' });
        if (typeof input.user !== 'string' || input.user.trim() === '') return problemReply(400, { detail: '"user" is an app user\'s user name or email.' });
        if (input.scope !== undefined && (typeof input.scope !== 'string' || input.scope.length > 500)) return problemReply(400, { detail: '"scope" is text, like "openid profile email".' });
        const scope = typeof input.scope === 'string' && input.scope.trim() !== '' ? input.scope.trim().split(/\s+/).join(' ') : 'openid profile email';
        let signed: ReturnType<typeof engine.oauth.runnerSignIn>;
        try {
          signed = engine.oauth.runnerSignIn(input.client, input.user.trim(), scope, new URL(options.baseUrl()).origin);
        } catch (error) {
          if (error instanceof OauthRunnerError) return problemReply(400, { detail: error.message });
          throw error;
        }
        let saved: RunnerOauthToken['saved'] = 'saved';
        try {
          files.setLocalTokens({ token: signed.accessToken, refreshToken: signed.refreshToken });
        } catch {
          saved = 'failed';
        }
        const claims = signed.idToken === undefined ? undefined : (JSON.parse(Buffer.from(signed.idToken.split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<string, unknown>);
        return jsonReply(200, { saved, expiresIn: signed.expiresIn, scope: signed.scope, ...(claims === undefined ? {} : { idTokenClaims: claims }) } satisfies RunnerOauthToken);
      },
    },
    {
      // A collection run (T17.E6): every saved request of a collection or folder, one after the other, sent as /runner/send
      // sends them. It adds nothing to the history.
      method: 'POST',
      pattern: '/runner/run',
      handler: async (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        try {
          const report = await runCollection(files, parseRun(parsed.value), (request, settings) => (local ? sendOverNetwork(request, settings, engine.outbound, jar, files.bodyFiles) : sendInProcess(engine, request)), appUser);
          return jsonReply(200, report satisfies RunnerRunReport);
        } catch (error) {
          return errorReply(error);
        }
      },
    },
    {
      // A run's report as JUnit XML (T17.E6), for Export in the app. Nothing is sent or run.
      method: 'POST',
      pattern: '/runner/junit',
      handler: (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        try {
          return jsonReply(200, { xml: junitReport(parseReport(parsed.value)) } satisfies RunnerJunit);
        } catch (error) {
          return errorReply(error);
        }
      },
    },
    {
      // Checks (T17.E5): runs checks and extracts on a response the runner already got. Nothing is sent or saved.
      method: 'POST',
      pattern: '/runner/checks',
      handler: (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        try {
          const input = parseChecksInput(parsed.value);
          return jsonReply(200, runChecks(input.response, input.checks, input.extract) satisfies RunnerChecksOutcome);
        } catch (error) {
          return errorReply(error);
        }
      },
    },
    {
      // Save as scenario (T17.E3): a runner response becomes a scenario on the endpoint that answers its method and path.
      method: 'POST',
      pattern: '/runner/save-scenario',
      handler: async (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        let input: ReturnType<typeof parseSaveScenario>;
        let made: ReturnType<typeof scenarioFromResponse>;
        let endpointId: string;
        try {
          input = parseSaveScenario(parsed.value);
          made = scenarioFromResponse(input.response);
          const found = input.endpointId ?? endpointFor(engine, input.method, input.url);
          if (found === undefined) return problemReply(404, { detail: `No endpoint of this backend answers ${input.method} ${input.url}. Send "endpointId" to pick one.` });
          endpointId = found;
          const endpoint = engine.definition.endpoints.find((candidate) => candidate.id === endpointId);
          if (endpoint === undefined) return problemReply(404, { detail: `No endpoint "${endpointId}".` });
          if (Object.hasOwn(endpoint.scenarios, input.name) && input.replace !== true) throw new RunnerFileConflict(`The endpoint "${endpointId}" already has a scenario "${input.name}". Send "replace": true to replace it.`, true);
        } catch (error) {
          return errorReply(error);
        }
        const created = !Object.hasOwn(engine.definition.endpoints.find((candidate) => candidate.id === endpointId)?.scenarios ?? {}, input.name);
        try {
          await options.manager.edit((draft) => {
            const endpoint = (draft.endpoints ?? []).find((candidate) => candidate.id === endpointId);
            if (endpoint === undefined) throw new RunnerFileNotFound(`No endpoint "${endpointId}".`);
            endpoint.scenarios = { ...endpoint.scenarios, [input.name]: made.scenario };
          });
        } catch (error) {
          return error instanceof RunnerFileNotFound ? problemReply(404, { detail: error.message }) : options.errorReply(error);
        }
        return jsonReply(created ? 201 : 200, { endpointId, name: input.name, created, scenario: made.scenario, droppedHeaders: made.droppedHeaders } satisfies RunnerSavedScenario);
      },
    },
    // ---- live connections (T17.E7): WebSockets and event streams the engine opens and holds; read with ?after=<seq>
    {
      method: 'POST',
      pattern: '/runner/live',
      handler: (ctx) =>
        withLive(async (clients) => {
          const parsed = readJson(ctx);
          if (!parsed.ok) return parsed.reply;
          try {
            return jsonReply(201, (await clients.open(parseLiveOpen(parsed.value, (name) => files.values(name), (name) => files.environmentDefaults(name), appUser))) satisfies RunnerLiveSession);
          } catch (error) {
            return errorReply(error);
          }
        }),
    },
    { method: 'GET', pattern: '/runner/live', handler: () => withLive((clients) => jsonReply(200, clients.list() satisfies RunnerLiveSession[])) },
    {
      method: 'GET',
      pattern: '/runner/live/:id',
      handler: (ctx, params) =>
        withLive((clients) => {
          const raw = ctx.query.get('after') ?? '0';
          const after = Number(raw);
          if (!/^\d+$/.test(raw) || !Number.isSafeInteger(after)) return problemReply(400, { detail: '"after" is the seq of the last message read (0 for all).' });
          return fileReply(() => jsonReply(200, clients.read(params.id ?? '', after) satisfies RunnerLiveRead));
        }),
    },
    {
      method: 'POST',
      pattern: '/runner/live/:id/send',
      handler: (ctx, params) =>
        withLive((clients) =>
          withJson(ctx, (value) => {
            const text = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as { text?: unknown }).text : undefined;
            if (typeof text !== 'string' || Object.keys(value as object).some((key) => key !== 'text')) throw new RunnerSendError('Send { "text": "…" }.');
            return jsonReply(200, clients.send(params.id ?? '', text) satisfies RunnerLiveMessage);
          }),
        ),
    },
    {
      method: 'DELETE',
      pattern: '/runner/live/:id',
      handler: (_ctx, params) =>
        withLive((clients) =>
          fileReply(() => {
            clients.close(params.id ?? '');
            return jsonReply(200, { ok: true });
          }),
        ),
    },
    // ---- saved requests (T17.E1): one file per request under requests/, folders are real folders
    { method: 'GET', pattern: '/runner/requests', handler: () => fileReply(() => jsonReply(200, files.tree() satisfies RunnerTree)) },
    { method: 'GET', pattern: '/runner/request', handler: (ctx) => fileReply(() => jsonReply(200, files.readRequest(ctx.query.get('path')) satisfies SavedRequest)) },
    {
      method: 'PUT',
      pattern: '/runner/request',
      handler: (ctx) =>
        withJson(ctx, (value) => {
          const { saved, created } = files.writeRequest(ctx.query.get('path'), value);
          return jsonReply(created ? 201 : 200, saved satisfies SavedRequest);
        }),
    },
    { method: 'PUT', pattern: '/runner/example', handler: (ctx) => withJson(ctx, (value) => jsonReply(200, files.saveExample(ctx.query.get('path'), value) satisfies RunnerExampleSaved)) },
    { method: 'DELETE', pattern: '/runner/example', handler: (ctx) => fileReply(() => jsonReply(200, files.deleteExample(ctx.query.get('path'), ctx.query.get('name')) satisfies SavedRequest)) },
    {
      method: 'DELETE',
      pattern: '/runner/request',
      handler: (ctx) =>
        fileReply(() => {
          files.deleteRequest(ctx.query.get('path'));
          return jsonReply(200, { ok: true });
        }),
    },
    { method: 'POST', pattern: '/runner/folders', handler: (ctx) => withJson(ctx, (value) => jsonReply(201, files.createFolder((value as { path?: unknown } | null)?.path) satisfies RunnerFolder)) },
    {
      method: 'DELETE',
      pattern: '/runner/folders',
      handler: (ctx) =>
        fileReply(() => {
          files.deleteFolder(ctx.query.get('path'), ctx.query.get('confirm') === 'true');
          return jsonReply(200, { ok: true });
        }),
    },
    { method: 'POST', pattern: '/runner/move', handler: (ctx) => withJson(ctx, (value) => jsonReply(200, files.move(value))) },
    { method: 'POST', pattern: '/runner/duplicate', handler: (ctx) => withJson(ctx, (value) => jsonReply(201, files.duplicate(value))) },
    {
      method: 'GET',
      pattern: '/runner/folder-settings',
      handler: (ctx) =>
        fileReply(() => {
          const path = ctx.query.get('path');
          if (ctx.query.get('inherited') === 'true') return jsonReply(200, files.inherited(path ?? '', ctx.query.get('kind') === 'folder' ? 'folder' : 'request') satisfies RunnerInherited);
          return jsonReply(200, files.folderSettings(path) satisfies RunnerFolderSettings);
        }),
    },
    { method: 'PUT', pattern: '/runner/folder-settings', handler: (ctx) => withJson(ctx, (value) => jsonReply(200, files.writeFolderSettings(value))) },
    { method: 'PUT', pattern: '/runner/order', handler: (ctx) => withJson(ctx, (value) => jsonReply(200, files.setOrder(value))) },
    // ---- environments: files under environments/; secret values stay in .data/secrets.json
    { method: 'GET', pattern: '/runner/environments', handler: () => fileReply(() => jsonReply(200, files.environments())) },
    {
      method: 'PUT',
      pattern: '/runner/environments/:name',
      handler: (ctx, params) =>
        withJson(ctx, (value) => {
          const { environment, created } = files.writeEnvironment(params.name ?? '', value);
          return jsonReply(created ? 201 : 200, environment satisfies RunnerEnvironment);
        }),
    },
    {
      method: 'PUT',
      pattern: '/runner/environments/:name/defaults',
      handler: (ctx, params) => withJson(ctx, (value) => jsonReply(200, files.setEnvironmentDefaults(params.name ?? '', value) satisfies RunnerEnvironment)),
    },
    {
      method: 'PUT',
      pattern: '/runner/environments/:name/overrides',
      handler: (ctx, params) =>
        withJson(ctx, (value) => {
          if (!local) return problemReply(400, { detail: 'A team server keeps no values for one machine: change the environment instead.' });
          return jsonReply(200, files.setOverrides(params.name ?? '', value) satisfies RunnerEnvironment);
        }),
    },
    {
      method: 'DELETE',
      pattern: '/runner/environments/:name',
      handler: (_ctx, params) =>
        fileReply(() => {
          files.deleteEnvironment(params.name ?? '');
          return jsonReply(200, { ok: true });
        }),
    },
    // ---- cookies: the jar a local engine's sends keep (a team server keeps none)
    { method: 'GET', pattern: '/runner/cookies', handler: () => jsonReply(200, { cookies: jar?.list() ?? [] } satisfies RunnerCookieList) },
    {
      method: 'DELETE',
      pattern: '/runner/cookies',
      handler: (ctx) => {
        const filter: { domain?: string; path?: string; name?: string } = {};
        for (const key of ['domain', 'path', 'name'] as const) {
          const value = ctx.query.get(key);
          if (value !== null) filter[key] = value;
        }
        return jsonReply(200, { removed: jar?.remove(filter) ?? 0 });
      },
    },
    // ---- the token after login: forgets `Local`'s {{token}} and {{refreshToken}} (T17.E1)
    {
      method: 'DELETE',
      pattern: '/runner/local-token',
      handler: () => {
        try {
          const had = Object.keys(files.localTokens()).length > 0;
          if (had) files.setLocalTokens(undefined);
          return jsonReply(200, { removed: had });
        } catch (error) {
          if (error instanceof RunnerSendError) return problemReply(400, { detail: error.message });
          throw error;
        }
      },
    },
    // ---- history: requests sent from a local engine (a team server keeps none)
    { method: 'GET', pattern: '/runner/history', handler: () => jsonReply(200, files.history() satisfies RunnerHistoryEntry[]) },
    {
      method: 'DELETE',
      pattern: '/runner/history',
      handler: () => {
        files.clearHistory();
        return jsonReply(200, { ok: true });
      },
    },
  ];
}
