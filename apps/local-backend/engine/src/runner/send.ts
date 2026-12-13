import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { closeSync, openSync, readSync } from 'node:fs';
import { request as httpRequest, type IncomingMessage, type OutgoingHttpHeaders } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { connect as tcpConnect, isIP, type Socket } from 'node:net';
import { connect as tlsConnect } from 'node:tls';
import { performance } from 'node:perf_hooks';
import { brotliDecompressSync, gunzipSync, inflateRawSync, inflateSync } from 'node:zlib';

import type { Engine } from '../engine.ts';
import { sniffMime } from '../media.ts';
import { checkOutboundUrl, safeAddresses, type OutboundPolicy } from '../outbound.ts';
import { publicPathOk } from '../public-path.ts';
import type { RunnerFolderAuth, RunnerHeader, RunnerInherited, RunnerRedirect, RunnerRequest, RunnerResponse, RunnerSendSettings, RunnerTiming } from '../shared/admin-api.ts';
import { graphqlAsHttp } from './graphql.ts';
import { parseRunnerRequest } from './request.ts';

/** A request that cannot be sent, with a reason for a person (a 400). */
export class RunnerSendError extends Error {}

/**
 * Reads the files a request sends (a binary body, a form's file fields). Only a local engine has one: its files are in
 * the backend folder (`RunnerFiles.bodyFile`). Throws `RunnerSendError` for a file it won't read.
 */
export interface BodyFiles {
  read(path: string): { bytes: Buffer; name: string };
}

/** Why a request that sends a file can't be sent here. */
export const FILES_LOCAL_ONLY = 'This request sends a file, and files are sent only by the engine on your own machine.';

/** A request that was sent but failed on the way (no answer, refused, timed out): a 502 with the reason. */
export class RunnerNetworkError extends Error {}

export const MAX_RUNNER_RESPONSE = 16 * 1024 * 1024;
export const DEFAULT_TIMEOUT_MS = 30_000;
export const MAX_TIMEOUT_MS = 300_000;
const MAX_REDIRECTS = 10;
const VARIABLE = /\{\{\s*(\$appUser:[^{}\s]{1,64}|\$?[A-Za-z0-9_.-]+)\s*\}\}/g;

/**
 * `{{$appUser:mona}}` ("Act as app user", T17.E2): an access token for this backend's app user `mona` (a user name or
 * email), issued fresh for each send. Only the engine that runs the backend fills it, and only for its own server.
 */
export const APP_USER_PREFIX = '$appUser:';

/** Issues the token `{{$appUser:<login>}}` stands for, or throws a `RunnerSendError` saying why it can't. */
export type AppUserToken = (login: string) => string;

/**
 * Dynamic variables, filled in fresh for each send: `{{$uuid}}` (also `{{$guid}}` and `{{$randomUUID}}`, as Postman
 * names them), `{{$timestamp}}` (Unix seconds), `{{$isoTimestamp}}` and `{{$randomInt}}` (0 to 1000). One send uses
 * one value per name, so an id written twice stays the same in the URL and the body.
 */
export const DYNAMIC_VARIABLES: Readonly<Record<string, (now: Date) => string>> = {
  $uuid: () => randomUUID(),
  $guid: () => randomUUID(),
  $randomUUID: () => randomUUID(),
  $timestamp: (now) => String(Math.floor(now.getTime() / 1000)),
  $isoTimestamp: (now) => now.toISOString(),
  $randomInt: () => String(randomInt(0, 1001)),
};

/** Replaces `{{name}}` in the URL, header values and body. Returns the names that have no value. */
export function resolveVariables(request: RunnerRequest, variables: Record<string, string>, now: Date = new Date(), appUser?: AppUserToken): { request: RunnerRequest; missing: string[] } {
  const missing = new Set<string>();
  const dynamic = new Map<string, string>();
  const fill = (text: string): string =>
    text.replace(VARIABLE, (whole, name: string) => {
      if (name.startsWith(APP_USER_PREFIX)) {
        if (appUser === undefined) {
          missing.add(name);
          return whole;
        }
        const value = dynamic.get(name) ?? appUser(name.slice(APP_USER_PREFIX.length));
        dynamic.set(name, value);
        return value;
      }
      if (name.startsWith('$')) {
        const make = Object.hasOwn(DYNAMIC_VARIABLES, name) ? DYNAMIC_VARIABLES[name] : undefined;
        if (make === undefined) {
          missing.add(name);
          return whole;
        }
        const value = dynamic.get(name) ?? make(now);
        dynamic.set(name, value);
        return value;
      }
      const value = variables[name];
      if (value === undefined) {
        missing.add(name);
        return whole;
      }
      return value;
    });
  const body = request.body;
  const resolved: RunnerRequest = {
    method: request.method,
    url: fill(request.url),
    headers: request.headers.map((header) => ({ name: header.name, value: fill(header.value) })),
    ...(body === undefined
      ? {}
      : {
          body:
            body.kind === 'form'
              ? { kind: 'form', fields: body.fields.map((field) => ('file' in field ? field : { name: field.name, value: fill(field.value) })) }
              : body.kind === 'graphql'
                ? { kind: 'graphql', query: fill(body.query), ...(body.variables === undefined ? {} : { variables: fill(body.variables) }), ...(body.operationName === undefined ? {} : { operationName: fill(body.operationName) }) }
                : body.kind === 'file'
                  ? body
                  : { kind: body.kind, text: fill(body.text) },
        }),
  };
  return { request: resolved, missing: [...missing] };
}

/**
 * The bytes to send and the headers to send them with (a form becomes multipart; JSON without a Content-Type gets one).
 * A file, as the body or a form field, is read with `files`; without it, a request with a file is refused.
 */
export function encodeBody(given: RunnerRequest, files?: BodyFiles): { headers: RunnerHeader[]; bytes: Buffer | undefined } {
  const http = graphqlAsHttp(given, true);
  if (!http.ok) throw new RunnerSendError(http.problem);
  const request = http.request;
  const body = request.body;
  if (body === undefined) return { headers: request.headers, bytes: undefined };
  if (body.kind === 'graphql') throw new RunnerSendError('A GraphQL body was not turned into JSON.');
  const hasType = request.headers.some((header) => header.name.toLowerCase() === 'content-type');
  const readFile = (path: string): { bytes: Buffer; name: string; type: string } => {
    if (files === undefined) throw new RunnerSendError(FILES_LOCAL_ONLY);
    const read = files.read(path);
    return { ...read, type: sniffMime(read.bytes.subarray(0, 4096)) ?? 'application/octet-stream' };
  };
  if (body.kind === 'file') {
    if (body.file.trim() === '') throw new RunnerSendError('Write the path of the file to send, such as fixtures/lamp.png.');
    const file = readFile(body.file);
    const headers = hasType ? request.headers : [...request.headers, { name: 'Content-Type', value: file.type }];
    return { headers, bytes: file.bytes };
  }
  if (body.kind !== 'form') {
    const headers = body.kind === 'json' && !hasType ? [...request.headers, { name: 'Content-Type', value: 'application/json' }] : request.headers;
    return { headers, bytes: Buffer.from(body.text, 'utf8') };
  }
  const boundary = `----RunnerBoundary${randomBytes(12).toString('hex')}`;
  const quoted = (text: string): string => text.replace(/["\r\n]/g, (char) => (char === '"' ? '%22' : ' '));
  const parts: Buffer[] = [];
  for (const field of body.fields) {
    const name = quoted(field.name);
    if ('file' in field) {
      const file = readFile(field.file);
      parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="${quoted(file.name)}"\r\nContent-Type: ${file.type}\r\n\r\n`, 'utf8'), file.bytes, Buffer.from('\r\n', 'utf8'));
      continue;
    }
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${field.value}\r\n`, 'utf8'));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));
  const headers = [...request.headers.filter((header) => header.name.toLowerCase() !== 'content-type'), { name: 'Content-Type', value: `multipart/form-data; boundary=${boundary}` }];
  return { headers, bytes: Buffer.concat(parts) };
}

/** Header list to Node's object: repeated names become a list, except Cookie, which is joined with "; ". */
function nodeHeaders(headers: RunnerHeader[]): OutgoingHttpHeaders {
  const out: Record<string, string | string[]> = {};
  for (const { name, value } of headers) {
    const key = name.toLowerCase();
    const existing = out[key];
    if (existing === undefined) out[key] = value;
    else if (key === 'cookie') out[key] = `${String(existing)}; ${value}`;
    else out[key] = Array.isArray(existing) ? [...existing, value] : [existing, value];
  }
  return out;
}

const TEXT_TYPE = /^text\/|json|xml|javascript|ecmascript|x-www-form-urlencoded|graphql|yaml|csv/i;

/** Text when the type says so, or when the bytes are valid UTF-8 without NUL; otherwise base64. */
export function bodyEncoding(bytes: Buffer, contentType: string | undefined): 'utf8' | 'base64' {
  if (contentType !== undefined && TEXT_TYPE.test(contentType)) return 'utf8';
  if (bytes.includes(0)) return 'base64';
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return 'utf8';
  } catch {
    return 'base64';
  }
}

function decompress(bytes: Buffer, encoding: string | undefined): Buffer {
  const name = (encoding ?? '').trim().toLowerCase();
  try {
    if (name === 'gzip' || name === 'x-gzip') return gunzipSync(bytes, { maxOutputLength: MAX_RUNNER_RESPONSE });
    if (name === 'br') return brotliDecompressSync(bytes, { maxOutputLength: MAX_RUNNER_RESPONSE });
    if (name === 'deflate') {
      try {
        return inflateSync(bytes, { maxOutputLength: MAX_RUNNER_RESPONSE });
      } catch {
        return inflateRawSync(bytes, { maxOutputLength: MAX_RUNNER_RESPONSE });
      }
    }
  } catch {
    // Too large to unpack or not really compressed: show the bytes as they came.
  }
  return bytes;
}

interface Hop {
  status: number;
  statusText: string;
  headers: RunnerHeader[];
  raw: Buffer;
  wireSize: number;
  truncated: boolean;
  timing: Omit<RunnerTiming, 'totalMs'>;
}

function rawHeaders(response: IncomingMessage): RunnerHeader[] {
  const list: RunnerHeader[] = [];
  for (let index = 0; index + 1 < response.rawHeaders.length; index += 2) list.push({ name: response.rawHeaders[index] ?? '', value: response.rawHeaders[index + 1] ?? '' });
  return list;
}

const ms = (from: number, to: number | undefined): number | undefined => (to === undefined ? undefined : Math.max(0, Math.round((to - from) * 10) / 10));

/** Errors that mean "nothing listens at this address": the next address of the host is tried, as browsers do (localhost can be ::1 or 127.0.0.1). */
const TRY_NEXT_ADDRESS = new Set(['ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'EADDRNOTAVAIL', 'EAFNOSUPPORT']);

/** A connection that failed before it was made, so another address of the host may answer. */
class NotConnected extends Error {
  readonly reason: Error;
  constructor(reason: Error) {
    super(reason.message);
    this.reason = reason;
  }
}

/** One exchange over the network: connects to an address that was checked, never follows a redirect itself. */
/** An HTTP proxy a send goes through: where it is, and the Proxy-Authorization its address carries, if any. */
export interface SendProxy {
  url: URL;
  authorization?: string;
}

/** Reads a proxy setting: an http: address with a host and a port, and no path. */
export function parseProxy(text: string): SendProxy {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new RunnerSendError(`The proxy "${text}" is not an address. Write it like http://proxy.local:8080.`);
  }
  if (url.protocol !== 'http:') throw new RunnerSendError('The proxy is an http:// address; https and SOCKS proxies are not supported.');
  if ((url.pathname !== '/' && url.pathname !== '') || url.search !== '' || url.hash !== '') throw new RunnerSendError('The proxy is a host and a port, like http://proxy.local:8080, with nothing after them.');
  const user = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const proxy: SendProxy = { url: new URL(`http://${url.host}`) };
  if (user !== '' || password !== '') proxy.authorization = `Basic ${Buffer.from(`${user}:${password}`, 'utf8').toString('base64')}`;
  return proxy;
}

/** Where a hop connects: straight to the server, or to a proxy. */
type Route = { proxy?: SendProxy };

async function exchange(url: URL, method: string, headers: OutgoingHttpHeaders, bytes: Buffer | undefined, policy: OutboundPolicy, insecure: boolean, deadline: number, route: Route = {}): Promise<Hop> {
  const started = performance.now();
  // Through a proxy, the proxy finds the server: this machine only looks up the proxy itself.
  const target = route.proxy?.url ?? url;
  const bare = target.hostname.replace(/^\[|\]$/g, '');
  let addresses: string[];
  try {
    addresses = await safeAddresses(target, policy);
  } catch (error) {
    throw new RunnerNetworkError(error instanceof Error ? error.message : `Could not find the host ${target.hostname}.`);
  }
  const resolvedAt = isIP(bare) === 0 ? performance.now() : undefined;
  let last: Error | undefined;
  for (const address of addresses) {
    try {
      return await exchangeAt(address, url, method, headers, bytes, insecure, deadline, started, resolvedAt, route);
    } catch (error) {
      if (!(error instanceof NotConnected)) throw error;
      last = error.reason;
    }
  }
  throw new RunnerNetworkError(networkReason(last ?? new Error(''), url, route));
}

/**
 * Opens a CONNECT tunnel through the proxy at `address` to the server of `url`, and answers the raw socket once the
 * proxy says 200. A refused tunnel is a network error that names the proxy's answer.
 */
function openTunnel(address: string, url: URL, proxy: SendProxy, deadline: number): Promise<Socket> {
  const port = url.port === '' ? '443' : url.port;
  const authority = `${url.hostname}:${port}`;
  return new Promise<Socket>((resolve, reject) => {
    const socket = tcpConnect({ host: address, port: proxy.url.port === '' ? 80 : Number(proxy.url.port) });
    let answer = Buffer.alloc(0);
    const timer = setTimeout(() => {
      socket.destroy(new RunnerNetworkError(`The proxy ${proxy.url.host} did not open a tunnel in time.`));
    }, Math.max(deadline - Date.now(), 1));
    const fail = (error: Error): void => {
      clearTimeout(timer);
      socket.destroy();
      reject(error);
    };
    socket.once('error', (error) => {
      if (error instanceof RunnerNetworkError) fail(error);
      else if (TRY_NEXT_ADDRESS.has((error as NodeJS.ErrnoException).code ?? '')) fail(new NotConnected(error));
      else fail(new RunnerNetworkError(networkReason(error, url, { proxy })));
    });
    socket.once('connect', () => {
      const lines = [`CONNECT ${authority} HTTP/1.1`, `Host: ${authority}`, ...(proxy.authorization === undefined ? [] : [`Proxy-Authorization: ${proxy.authorization}`]), '', ''];
      socket.write(lines.join('\r\n'));
    });
    const onData = (chunk: Buffer): void => {
      answer = Buffer.concat([answer, chunk]);
      const end = answer.indexOf('\r\n\r\n');
      if (end < 0) {
        if (answer.length > 16 * 1024) fail(new RunnerNetworkError(`The proxy ${proxy.url.host} sent an answer that is not HTTP.`));
        return;
      }
      socket.off('data', onData);
      const status = /^HTTP\/1\.[01] (\d{3})(.*)/.exec(answer.subarray(0, end).toString('latin1').split('\r\n')[0] ?? '');
      if (status?.[1] !== '200') {
        const code = status?.[1] ?? 'no status';
        fail(new RunnerNetworkError(code === '407' ? `The proxy ${proxy.url.host} wants a user name and password (407). Add them to its address.` : `The proxy ${proxy.url.host} did not open a tunnel to ${authority} (${code}${status?.[2] ?? ''}).`));
        return;
      }
      clearTimeout(timer);
      socket.removeAllListeners('error');
      // From here the TLS socket on top reports failures to the request.
      socket.on('error', () => undefined);
      const rest = answer.subarray(end + 4);
      if (rest.length > 0) socket.unshift(rest);
      resolve(socket);
    };
    socket.on('data', onData);
  });
}

async function exchangeAt(
  address: string,
  url: URL,
  method: string,
  headers: OutgoingHttpHeaders,
  bytes: Buffer | undefined,
  insecure: boolean,
  deadline: number,
  started: number,
  resolvedAt: number | undefined,
  route: Route = {},
): Promise<Hop> {
  const bare = url.hostname.replace(/^\[|\]$/g, '');
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new RunnerNetworkError('No response before the time limit.');
  const secure = url.protocol === 'https:';
  const proxy = route.proxy;
  // https through a proxy: a CONNECT tunnel first, then TLS to the server inside it.
  const tunnel = proxy !== undefined && secure ? await openTunnel(address, url, proxy, deadline) : undefined;
  const tunnelledAt = tunnel === undefined ? undefined : performance.now();
  return new Promise<Hop>((resolve, reject) => {
    let connectedAt: number | undefined = tunnelledAt;
    let secureAt: number | undefined;
    let firstByteAt: number | undefined;
    let writtenAt: number | undefined;
    const send = secure ? httpsRequest : httpRequest;
    const servername = isIP(bare) === 0 ? bare : undefined;
    const viaProxy = proxy !== undefined && !secure;
    const request = send(
      {
        // The address found for the proxy when there is one, else for the server.
        hostname: address,
        port: viaProxy ? (proxy.url.port === '' ? 80 : Number(proxy.url.port)) : url.port === '' ? undefined : Number(url.port),
        // An http request through a proxy names the whole address; the proxy forwards it.
        path: viaProxy ? url.href : `${url.pathname}${url.search}`,
        method,
        agent: false,
        headers: {
          host: url.host,
          ...headers,
          ...(viaProxy && proxy.authorization !== undefined ? { 'proxy-authorization': proxy.authorization } : {}),
          ...(bytes === undefined ? {} : { 'content-length': String(bytes.length) }),
        },
        ...(secure ? { servername, rejectUnauthorized: !insecure } : {}),
        ...(tunnel === undefined ? {} : { createConnection: () => tlsConnect({ socket: tunnel, ...(servername === undefined ? {} : { servername }), rejectUnauthorized: !insecure }) }),
      },
      (response) => {
        firstByteAt = performance.now();
        const chunks: Buffer[] = [];
        let size = 0;
        let kept = 0;
        let truncated = false;
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (kept < MAX_RUNNER_RESPONSE) {
            const part = chunk.subarray(0, MAX_RUNNER_RESPONSE - kept);
            chunks.push(part);
            kept += part.length;
          }
          if (size > MAX_RUNNER_RESPONSE) {
            truncated = true;
            response.destroy();
          }
        });
        const finish = (): void => {
          clearTimeout(timer);
          const doneAt = performance.now();
          const writeStart = writtenAt ?? secureAt ?? connectedAt ?? started;
          resolve({
            status: response.statusCode ?? 0,
            statusText: response.statusMessage ?? '',
            headers: rawHeaders(response),
            raw: Buffer.concat(chunks),
            wireSize: Math.min(size, MAX_RUNNER_RESPONSE),
            truncated,
            timing: {
              ...(resolvedAt === undefined ? {} : { dnsMs: ms(started, resolvedAt) }),
              ...(connectedAt === undefined ? {} : { connectMs: ms(resolvedAt ?? started, connectedAt) }),
              ...(secureAt === undefined || connectedAt === undefined ? {} : { tlsMs: ms(connectedAt, secureAt) }),
              firstByteMs: ms(writeStart, firstByteAt),
              downloadMs: ms(firstByteAt ?? doneAt, doneAt),
            },
          });
        };
        response.on('end', finish);
        response.on('close', finish);
      },
    );
    request.on('socket', (socket: Socket) => {
      socket.once('connect', () => {
        connectedAt = performance.now();
      });
      socket.once('secureConnect', () => {
        secureAt = performance.now();
      });
    });
    request.on('finish', () => {
      writtenAt = performance.now();
    });
    const timer = setTimeout(() => request.destroy(new RunnerNetworkError(`No response within ${String(Math.round(remaining / 1000))} seconds.`)), remaining);
    request.on('error', (error) => {
      clearTimeout(timer);
      if (error instanceof RunnerNetworkError) reject(error);
      else if (connectedAt === undefined && TRY_NEXT_ADDRESS.has((error as NodeJS.ErrnoException).code ?? '')) reject(new NotConnected(error));
      else reject(new RunnerNetworkError(networkReason(error, url, connectedAt === undefined ? route : {})));
    });
    request.end(bytes);
  });
}

function networkReason(error: Error, url: URL, route: Route = {}): string {
  const code = (error as NodeJS.ErrnoException).code;
  if (route.proxy !== undefined && code !== undefined && ['ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN'].includes(code)) return `Could not reach the proxy ${route.proxy.url.host} (${code}).`;
  if (code === 'ECONNREFUSED') return `${url.host} refused the connection. Is the server running?`;
  if (code === 'ECONNRESET') return `${url.host} closed the connection.`;
  if (code === 'EHOSTUNREACH' || code === 'ENETUNREACH' || code === 'EADDRNOTAVAIL' || code === 'EAFNOSUPPORT') return `${url.host} could not be reached from this machine.`;
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return `Could not find the host ${url.hostname}.`;
  if (code !== undefined && /CERT|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code)) return `The TLS certificate of ${url.host} is not trusted (${code}). Turn on "accept any certificate" for a local server.`;
  return error.message === '' ? `The request to ${url.host} failed.` : error.message;
}

function finishResponse(url: string, hop: Hop, startedAt: number, redirects: RunnerRedirect[], via: RunnerResponse['via']): RunnerResponse {
  const header = (name: string): string | undefined => hop.headers.find((entry) => entry.name.toLowerCase() === name)?.value;
  const bytes = decompress(hop.raw, header('content-encoding'));
  const encoding = bodyEncoding(bytes, header('content-type'));
  return {
    url,
    status: hop.status,
    statusText: hop.statusText,
    headers: hop.headers,
    encoding,
    body: bytes.toString(encoding),
    size: hop.wireSize,
    truncated: hop.truncated,
    timing: { totalMs: Math.round((performance.now() - startedAt) * 10) / 10, ...hop.timing },
    redirects,
    via,
  };
}

/** The part of the cookie jar a send uses: the Cookie header for an address, and keeping what a response set. */
export interface SendCookies {
  header(url: URL): string | undefined;
  store(setCookies: readonly string[], url: URL): number;
}

/** A request's own Cookie header with the jar's cookies added, leaving out any name the request already sends. */
function withJarCookies(own: string | undefined, jar: string | undefined): string | undefined {
  if (jar === undefined) return own;
  if (own === undefined || own.trim() === '') return jar;
  const names = new Set(own.split(';').map((pair) => pair.split('=')[0]?.trim() ?? ''));
  const extra = jar.split('; ').filter((pair) => !names.has(pair.split('=')[0] ?? ''));
  return extra.length === 0 ? own : `${own}; ${extra.join('; ')}`;
}

/**
 * Sends a runner request from this machine, following redirects as browsers do (each address checked against `policy`).
 * With `jar` (and `settings.cookies` not false), each hop sends the jar's cookies for its address and keeps the ones
 * its response sets, so a login's session cookie reaches the next hop and the next send. With `files`, the request can
 * send files from the backend folder.
 */
export async function sendOverNetwork(request: RunnerRequest, settings: RunnerSendSettings, policy: OutboundPolicy, jar?: SendCookies, files?: BodyFiles): Promise<RunnerResponse> {
  const cookies = settings.cookies === false ? undefined : jar;
  const startedAt = performance.now();
  const deadline = Date.now() + clampTimeout(settings.timeoutMs);
  const encoded = encodeBody(request, files);
  let url = checkUrl(request.url, policy);
  const route: Route = settings.proxy === undefined ? {} : { proxy: parseProxy(settings.proxy) };
  // The proxy finds the server, so this machine can't check its address: only an engine that may reach any address uses one.
  if (route.proxy !== undefined && !policy.allowPrivate) throw new RunnerSendError('A proxy is used only by the engine on your own machine.');
  let method = request.method;
  let headers = encoded.headers;
  let bytes = encoded.bytes;
  const redirects: RunnerRedirect[] = [];
  for (;;) {
    let sent = headers;
    if (cookies !== undefined) {
      const own = headers.filter((header) => header.name.toLowerCase() === 'cookie').map((header) => header.value).join('; ');
      const merged = withJarCookies(own === '' ? undefined : own, cookies.header(url));
      sent = headers.filter((header) => header.name.toLowerCase() !== 'cookie');
      if (merged !== undefined) sent = [...sent, { name: 'Cookie', value: merged }];
    }
    const hop = await exchange(url, method, nodeHeaders(sent), method === 'GET' || method === 'HEAD' ? (bytes?.length === 0 ? undefined : bytes) : bytes, policy, settings.insecureTls === true, deadline, route);
    cookies?.store(hop.headers.filter((entry) => entry.name.toLowerCase() === 'set-cookie').map((entry) => entry.value), url);
    const location = hop.headers.find((entry) => entry.name.toLowerCase() === 'location')?.value;
    if (settings.followRedirects === false || location === undefined || ![301, 302, 303, 307, 308].includes(hop.status)) return finishResponse(url.href, hop, startedAt, redirects, 'network');
    if (redirects.length >= MAX_REDIRECTS) throw new RunnerNetworkError(`More than ${String(MAX_REDIRECTS)} redirects.`);
    let next: URL;
    try {
      next = checkUrl(new URL(location, url).href, policy);
    } catch (error) {
      throw new RunnerNetworkError(`The response redirects to an address that is not followed: ${error instanceof Error ? error.message : location}`);
    }
    redirects.push({ status: hop.status, url: next.href });
    if (hop.status === 303 || ((hop.status === 301 || hop.status === 302) && method === 'POST')) {
      if (method !== 'HEAD') method = 'GET';
      bytes = undefined;
      headers = headers.filter((header) => !['content-type', 'content-length'].includes(header.name.toLowerCase()));
    }
    // Like browsers: credentials do not follow a redirect to another origin.
    if (next.origin !== url.origin) headers = headers.filter((header) => !['authorization', 'cookie', 'proxy-authorization'].includes(header.name.toLowerCase()));
    url = next;
  }
}

function checkUrl(raw: string, policy: OutboundPolicy): URL {
  try {
    return checkOutboundUrl(raw, policy);
  } catch (error) {
    throw new RunnerSendError(error instanceof Error ? error.message : 'That URL cannot be called.');
  }
}

export function clampTimeout(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return DEFAULT_TIMEOUT_MS;
  return Math.min(Math.round(value), MAX_TIMEOUT_MS);
}

/**
 * Team server: the backend answers its own API in process. The URL's path must be under the backend's public prefix
 * (`/b/<id>/...`); any host is accepted because no connection is made, and nothing else can be reached.
 */
export async function sendInProcess(engine: Engine, request: RunnerRequest): Promise<RunnerResponse> {
  const startedAt = performance.now();
  const prefix = engine.publicPrefix;
  let url: URL;
  try {
    url = new URL(request.url, 'http://in-process.invalid');
  } catch {
    throw new RunnerSendError('That is not a valid URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new RunnerSendError('Only http: and https: URLs are sent.');
  const inside = url.pathname === prefix || url.pathname.startsWith(`${prefix}/`);
  const path = inside ? url.pathname.slice(prefix.length) || '/' : '';
  if (!inside || !publicPathOk(`${path}${url.search}`)) {
    throw new RunnerSendError(`On a team server the runner sends only to this backend's own API: a URL whose path starts with ${prefix}/.`);
  }
  const encoded = encodeBody(request);
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(nodeHeaders(encoded.headers))) headers[name] = Array.isArray(value) ? value.join(', ') : String(value);
  const reply = await engine.handle({
    method: request.method,
    path,
    url: `${path}${url.search}`,
    query: url.searchParams,
    headers,
    bodyText: encoded.bytes?.toString('utf8') ?? '',
  });
  let raw: Buffer;
  if (reply.raw !== undefined) raw = typeof reply.raw === 'string' ? Buffer.from(reply.raw, 'utf8') : Buffer.from(reply.raw);
  else if (reply.body !== undefined) raw = Buffer.from(JSON.stringify(reply.body), 'utf8');
  else if (reply.file !== undefined) raw = readRange(reply.file.path, reply.file.start, reply.file.end);
  else {
    reply.stream?.destroy();
    raw = Buffer.alloc(0);
  }
  const truncated = raw.length > MAX_RUNNER_RESPONSE;
  if (truncated) raw = raw.subarray(0, MAX_RUNNER_RESPONSE);
  const replyHeaders: RunnerHeader[] = Object.entries(reply.headers).map(([name, value]) => ({ name, value }));
  if (reply.body !== undefined && reply.raw === undefined && !replyHeaders.some((header) => header.name.toLowerCase() === 'content-type')) replyHeaders.push({ name: 'content-type', value: 'application/json' });
  for (const cookie of reply.cookies ?? []) replyHeaders.push({ name: 'set-cookie', value: cookie });
  return finishResponse(url.href, { status: reply.status, statusText: '', headers: replyHeaders, raw, wireSize: raw.length, truncated, timing: {} }, startedAt, [], 'in-process');
}

function readRange(path: string, start: number, end: number): Buffer {
  const length = Math.max(0, Math.min(end - start + 1, MAX_RUNNER_RESPONSE + 1));
  const buffer = Buffer.alloc(length);
  const fd = openSync(path, 'r');
  try {
    const read = readSync(fd, buffer, 0, length, start);
    return buffer.subarray(0, read);
  } finally {
    closeSync(fd);
  }
}

/** Reads `settings` of a send or a saved request, or throws a reason. */
export function parseSendSettings(value: unknown, label = 'settings'): RunnerSendSettings {
  const settings: RunnerSendSettings = {};
  if (value === undefined) return settings;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new RunnerSendError(`"${label}" is an object.`);
  const raw = value as Record<string, unknown>;
  for (const key of Object.keys(raw)) if (!['followRedirects', 'insecureTls', 'timeoutMs', 'cookies', 'proxy'].includes(key)) throw new RunnerSendError(`${label}.${key} is not a setting.`);
  if (raw.proxy !== undefined) {
    if (typeof raw.proxy !== 'string' || raw.proxy.length > 2048) throw new RunnerSendError(`${label}.proxy is the proxy's address, like http://proxy.local:8080.`);
    if (raw.proxy.trim() !== '') settings.proxy = raw.proxy.trim();
  }
  if (raw.followRedirects !== undefined) {
    if (typeof raw.followRedirects !== 'boolean') throw new RunnerSendError(`${label}.followRedirects is true or false.`);
    settings.followRedirects = raw.followRedirects;
  }
  if (raw.insecureTls !== undefined) {
    if (typeof raw.insecureTls !== 'boolean') throw new RunnerSendError(`${label}.insecureTls is true or false.`);
    settings.insecureTls = raw.insecureTls;
  }
  if (raw.cookies !== undefined) {
    if (typeof raw.cookies !== 'boolean') throw new RunnerSendError(`${label}.cookies is true or false.`);
    settings.cookies = raw.cookies;
  }
  if (raw.timeoutMs !== undefined) {
    if (typeof raw.timeoutMs !== 'number' || !Number.isFinite(raw.timeoutMs) || raw.timeoutMs <= 0) throw new RunnerSendError(`${label}.timeoutMs is a number of milliseconds above 0.`);
    settings.timeoutMs = raw.timeoutMs;
  }
  return settings;
}

const sameHeader = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** Whether a URL's query already has a parameter of this name (before any `#`). */
function hasQueryParam(url: string, name: string): boolean {
  const query = url.split('#')[0]?.split('?').slice(1).join('?') ?? '';
  return query.split('&').some((pair) => {
    const key = pair.split('=')[0] ?? '';
    try {
      return decodeURIComponent(key.replace(/\+/g, ' ')) === name;
    } catch {
      return key === name;
    }
  });
}

/** Base64 of UTF-8 text, as Basic auth sends it. */
const base64 = (text: string): string => Buffer.from(text, 'utf8').toString('base64');

/**
 * A request with a folder's auth written in, unless it sets its own: an `Authorization` header for Bearer, Basic and
 * an app user (`Bearer {{$appUser:mona}}`),
 * or a header or query parameter of the key's name for an API key. Values keep their `{{variables}}`.
 */
export function withFolderAuth(request: RunnerRequest, auth: RunnerFolderAuth | undefined): RunnerRequest {
  if (auth === undefined) return request;
  const has = (name: string) => request.headers.some((header) => sameHeader(header.name, name));
  if (auth.kind === 'apikey') {
    if (has(auth.name) || hasQueryParam(request.url, auth.name)) return request;
    if (auth.place === 'header') return { ...request, headers: [...request.headers, { name: auth.name, value: auth.value }] };
    const [base = '', fragment] = request.url.split(/#(.*)/s);
    const pair = `${encodeURIComponent(auth.name)}=${auth.value}`;
    const url = `${base}${base.includes('?') ? (base.endsWith('?') || base.endsWith('&') ? '' : '&') : '?'}${pair}${fragment === undefined ? '' : `#${fragment}`}`;
    return { ...request, url };
  }
  if (has('Authorization')) return request;
  const value = auth.kind === 'bearer' ? `Bearer ${auth.token}` : auth.kind === 'appuser' ? `Bearer {{${APP_USER_PREFIX}${auth.user}}}` : `Basic ${base64(`${auth.username}:${auth.password}`)}`;
  return { ...request, headers: [...request.headers, { name: 'Authorization', value }] };
}

/**
 * A request with its folders' headers added, except those whose name it sets itself (names compare without case).
 * They go after the request's own headers and before a folder's auth. Values keep their `{{variables}}`.
 */
export function withFolderHeaders(request: RunnerRequest, headers: RunnerInherited['headers']): RunnerRequest {
  const added = (headers ?? []).filter((folder) => !request.headers.some((header) => sameHeader(header.name, folder.name)));
  if (added.length === 0) return request;
  return { ...request, headers: [...request.headers, ...added.map(({ name, value }) => ({ name, value }))] };
}

/** A request with what its environment gives it, after its own and its folders': the headers, then the auth. */
export const withEnvironment = (request: RunnerRequest, defaults: Pick<RunnerInherited, 'headers' | 'auth'>): RunnerRequest => withFolderAuth(withFolderHeaders(request, defaults.headers), defaults.auth);

/** A saved request with what its folders give it: their headers, then their auth. */
export const withFolders = (request: RunnerRequest, inherited: RunnerInherited): RunnerRequest => withFolderAuth(withFolderHeaders(request, inherited.headers), inherited.auth);

/**
 * Checks a send and fills in its variables. `environment` names an environment whose values come first; `variables`
 * win over them. `lookup` returns an environment's values, or undefined when there is no such environment. A send that
 * names its saved request's `path` gets its folders' variables (under the environment's), headers and auth from `inherit`,
 * then the environment's own headers and auth from `environmentDefaults`. `written` is the request before those.
 */
export function prepareSend(
  value: unknown,
  lookup: (environment: string) => Record<string, string> | undefined = () => undefined,
  inherit?: (path: string) => RunnerInherited,
  environmentDefaults?: (environment: string) => Pick<RunnerInherited, 'headers' | 'auth'>,
  appUser?: (login: string, url: string) => string,
): { request: RunnerRequest; written: RunnerRequest; settings: RunnerSendSettings; environment?: string } {
  if (typeof value !== 'object' || value === null) throw new RunnerSendError('Send { "request": { … } }.');
  const input = value as { request?: unknown; environment?: unknown; variables?: unknown; settings?: unknown; path?: unknown };
  let parsed = parseRunnerRequest(input.request);
  if (!parsed.ok) throw new RunnerSendError(`Invalid request: ${parsed.problems.join('; ')}`);
  const variables: Record<string, string> = {};
  if (input.path !== undefined && inherit !== undefined) {
    if (typeof input.path !== 'string') throw new RunnerSendError('"path" is the saved request\'s path, like "Todos/List todos".');
    const inherited = inherit(input.path);
    Object.assign(variables, inherited.variables);
    parsed = { ok: true, request: withFolders(parsed.request, inherited) };
  }
  let environment: string | undefined;
  if (input.environment !== undefined) {
    if (typeof input.environment !== 'string' || input.environment === '') throw new RunnerSendError('"environment" is the name of an environment.');
    const values = lookup(input.environment);
    if (values === undefined) throw new RunnerSendError(`No environment "${input.environment}".`);
    Object.assign(variables, values);
    environment = input.environment;
  }
  if (input.variables !== undefined) {
    if (typeof input.variables !== 'object' || input.variables === null || Array.isArray(input.variables)) throw new RunnerSendError('"variables" is an object of names to text values.');
    for (const [name, text] of Object.entries(input.variables)) {
      if (typeof text !== 'string') throw new RunnerSendError(`The variable "${name}" is not text.`);
      variables[name] = text;
    }
  }
  const settings = parseSendSettings(input.settings);
  // The environment's headers and auth come after the request's own and its folders' (T17.E2).
  const defaults = environment === undefined || environmentDefaults === undefined ? undefined : environmentDefaults(environment);
  const sent = defaults === undefined ? parsed.request : withEnvironment(parsed.request, defaults);
  // The address the request goes to decides whether an app user's token may go with it.
  const target = appUser === undefined ? '' : resolveVariables({ method: sent.method, url: sent.url, headers: [] }, variables).request.url;
  const { request, missing } = resolveVariables(sent, variables, new Date(), appUser === undefined ? undefined : (login) => appUser(login, target));
  if (settings.proxy !== undefined) {
    const filled = resolveVariables({ method: 'GET', url: settings.proxy, headers: [] }, variables);
    missing.push(...filled.missing.filter((name) => !missing.includes(name)));
    settings.proxy = filled.request.url;
  }
  if (missing.length > 0) throw new RunnerSendError(`No value for ${missing.map((name) => `{{${name}}}`).join(', ')}.`);
  const again = parseRunnerRequest(request);
  if (!again.ok) throw new RunnerSendError(`After filling in the variables, the request is invalid: ${again.problems.join('; ')}`);
  const http = graphqlAsHttp(again.request, true);
  if (!http.ok) throw new RunnerSendError(http.problem);
  return { request: http.request, written: parsed.request, settings, ...(environment === undefined ? {} : { environment }) };
}
