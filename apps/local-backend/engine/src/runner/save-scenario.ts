import type { Engine } from '../engine.ts';
import { MAX_OUTPUT_CHARS } from '../placeholders.ts';
import { isTemplateRef } from '../responses.ts';
import { HTTP_METHODS } from '../schema.ts';
import type { RunnerHeader, RunnerSaveScenario, RunnerScenario } from '../shared/admin-api.ts';
import { BUILTIN_SCENARIOS } from '../shared/scenarios.ts';
import { RunnerSendError } from './send.ts';

/**
 * Headers a saved scenario leaves out: the mock sets these itself (`content-type`, `content-length`, `date`), they
 * describe the transport or the server that answered, or they may carry a session (`set-cookie`).
 */
const DROPPED = /^(content-type|content-length|content-encoding|transfer-encoding|connection|keep-alive|date|server|etag|last-modified|vary|age|via|alt-svc|set-cookie|strict-transport-security|x-powered-by|access-control-.*|x-tempo-.*|upgrade|te|trailer)$/;

/** What filling placeholders costs for a value, as the engine counts it when it answers (`placeholders.ts`). */
function fillCost(value: unknown): number {
  if (typeof value === 'string') return value.length + 4;
  if (Array.isArray(value)) return value.reduce<number>((sum, item) => sum + fillCost(item), 4);
  if (typeof value === 'object' && value !== null) return Object.entries(value).reduce<number>((sum, [key, child]) => sum + key.length + 4 + fillCost(child), 4);
  return 12;
}

/** Text with `{{` written as `\{{`, so the mock answers it as it is instead of filling it in. */
const literal = (text: string): string => text.replaceAll('{{', '\\{{');

function literalJson(value: unknown): unknown {
  if (typeof value === 'string') return literal(value);
  if (Array.isArray(value)) return value.map(literalJson);
  if (typeof value === 'object' && value !== null) {
    const out: Record<string, unknown> = {};
    // `defineProperty`, not assignment: a key named `__proto__` stays a plain property.
    for (const [key, child] of Object.entries(value)) Object.defineProperty(out, key, { value: literalJson(child), enumerable: true, writable: true, configurable: true });
    return out;
  }
  return value;
}

const isHeader = (value: unknown): value is RunnerHeader => typeof value === 'object' && value !== null && typeof (value as RunnerHeader).name === 'string' && typeof (value as RunnerHeader).value === 'string';

/** Reads `POST /runner/save-scenario`'s body, or throws a reason. */
export function parseSaveScenario(value: unknown): RunnerSaveScenario {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new RunnerSendError('Send { "method", "url", "name", "response": { "status", "headers", "encoding", "body" } }.');
  const raw = value as Record<string, unknown>;
  for (const key of Object.keys(raw)) if (!['method', 'url', 'endpointId', 'name', 'response', 'replace'].includes(key)) throw new RunnerSendError(`"${key}" is not part of a saved scenario.`);
  if (typeof raw.method !== 'string' || !(HTTP_METHODS as readonly string[]).includes(raw.method.toUpperCase())) throw new RunnerSendError(`"method" is one of ${HTTP_METHODS.join(', ')}.`);
  if (typeof raw.url !== 'string' || raw.url === '') throw new RunnerSendError('"url" is the URL the request was sent to.');
  if (raw.endpointId !== undefined && (typeof raw.endpointId !== 'string' || raw.endpointId === '')) throw new RunnerSendError('"endpointId" is the id of an endpoint.');
  if (typeof raw.name !== 'string' || raw.name.trim() !== raw.name || raw.name === '' || raw.name.length > 100 || /[\u0000-\u001f\u007f]/.test(raw.name)) throw new RunnerSendError('"name" is 1 to 100 characters, with no space at either end.');
  if (Object.hasOwn(BUILTIN_SCENARIOS, raw.name)) throw new RunnerSendError(`"${raw.name}" is a built-in scenario. Pick another name.`);
  if (raw.replace !== undefined && typeof raw.replace !== 'boolean') throw new RunnerSendError('"replace" is true or false.');
  const response = typeof raw.response === 'object' && raw.response !== null && !Array.isArray(raw.response) ? (raw.response as Record<string, unknown>) : undefined;
  if (response === undefined) throw new RunnerSendError('"response" is the response to save: { "status", "headers", "encoding", "body" }.');
  const { status, headers, encoding, body, truncated } = response;
  if (typeof status !== 'number' || !Number.isInteger(status) || status < 100 || status > 599) throw new RunnerSendError('response.status is a status from 100 to 599.');
  if (!Array.isArray(headers) || !headers.every(isHeader)) throw new RunnerSendError('response.headers is a list of { "name", "value" }.');
  if (encoding !== 'utf8' && encoding !== 'base64') throw new RunnerSendError('response.encoding is "utf8" or "base64".');
  if (typeof body !== 'string') throw new RunnerSendError('response.body is text.');
  if (truncated !== undefined && typeof truncated !== 'boolean') throw new RunnerSendError('response.truncated is true or false.');
  return {
    method: raw.method.toUpperCase(),
    url: raw.url,
    ...(raw.endpointId === undefined ? {} : { endpointId: raw.endpointId as string }),
    name: raw.name,
    response: { status, headers, encoding, body, ...(truncated === undefined ? {} : { truncated }) },
    ...(raw.replace === undefined ? {} : { replace: raw.replace }),
  };
}

/**
 * The scenario a runner response makes: its status, the headers worth keeping and its JSON body, with `{{` kept as
 * text. A scenario answers JSON, so a body that is not JSON, or was cut short, is refused.
 */
export function scenarioFromResponse(response: RunnerSaveScenario['response']): { scenario: RunnerScenario; droppedHeaders: string[] } {
  if (response.truncated === true) throw new RunnerSendError('The body was cut short at 16 MB, so it cannot be saved as a scenario.');
  const scenario: RunnerScenario = { status: response.status };
  if (response.body !== '') {
    if (response.encoding !== 'utf8') throw new RunnerSendError('Only a JSON body can be saved as a scenario: a scenario answers JSON, and this body is binary.');
    let json: unknown;
    try {
      json = JSON.parse(response.body);
    } catch {
      throw new RunnerSendError('Only a JSON body can be saved as a scenario: a scenario answers JSON, and this body is not JSON.');
    }
    if (isTemplateRef(json)) throw new RunnerSendError('This body looks like a response template reference ({ "template": … }), so the mock would not answer it as it is.');
    const body = literalJson(json);
    if (fillCost(body) > MAX_OUTPUT_CHARS) throw new RunnerSendError(`The body is too large for a scenario (at most about ${String(MAX_OUTPUT_CHARS / 1024)} KB).`);
    scenario.body = body;
  }
  const kept: Record<string, string> = {};
  const dropped = new Set<string>();
  for (const header of response.headers) {
    const name = header.name.toLowerCase();
    if (DROPPED.test(name) || !/^[a-z0-9-]+$/.test(name)) dropped.add(name);
    else kept[name] = name in kept ? `${kept[name] ?? ''}, ${literal(header.value)}` : literal(header.value);
  }
  if (Object.keys(kept).length > 0) scenario.headers = kept;
  return { scenario, droppedHeaders: [...dropped].sort() };
}

/** The endpoint that answers this method and URL, by its path (a team server's `/b/<id>` in front is taken off). */
export function endpointFor(engine: Engine, method: string, url: string): string | undefined {
  let path: string;
  try {
    path = new URL(url, 'http://placeholder.invalid').pathname;
  } catch {
    return undefined;
  }
  const prefix = engine.publicPrefix;
  if (prefix !== '' && (path === prefix || path.startsWith(`${prefix}/`))) path = path.slice(prefix.length) || '/';
  const match = engine.router.match(method, path);
  return match.kind === 'found' ? match.route.endpoint.id : undefined;
}
