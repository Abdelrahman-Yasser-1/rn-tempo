import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

import { loopbackHost, sameToken } from '../admin.ts';
import type { AgentRegistry, McpConnections } from './agents.ts';
import { isProfile, narrow, parseToolList, type McpPermissions } from './permissions.ts';
import { createMcpServer } from './server.ts';
import { MCP_TOOLS, type McpTool, type ToolContext } from './tools.ts';

/** The one path the MCP listener answers. */
export const MCP_PATH = '/mcp';
/** What the Connected list calls a caller that used the shared token. */
export const SHARED_TOKEN_NAME = 'Shared token';
const MAX_BODY = 4 * 1024 * 1024;

export interface McpHttpOptions {
  context: ToolContext;
  /** The per-install token (`home.ts`); every request must carry it as a bearer token. */
  token: string;
  /** The permissions every request starts from, read per request so a change in the app applies at once. */
  permissions: () => McpPermissions;
  tools?: readonly McpTool[];
  /** Named agent tokens (T17.M19). A request may carry one of these instead of the shared `token`. */
  agents?: AgentRegistry;
  /** Where each call is noted, for the Connected list. */
  connections?: McpConnections;
}

/** Headers a client sends to narrow its own permissions (the `mcp` command passes `--profile` and `--disable-tools` this way). */
export const PROFILE_HEADER = 'x-tempo-mcp-profile';
export const DISABLE_TOOLS_HEADER = 'x-tempo-mcp-disable-tools';
/** Sent by the `mcp` command's relay so the Connected list can tell stdio from HTTP. */
export const TRANSPORT_HEADER = 'x-tempo-mcp-transport';

const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const isLoopback = (address: string | undefined): boolean => address !== undefined && LOOPBACK_ADDRESSES.has(address);

/** True for an Origin on this computer (`http://localhost:6274`, `http://127.0.0.1`), the only ones a browser-based client may use. */
export function loopbackOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]');
  } catch {
    return false;
  }
}

/** A JSON-RPC error without an id, as the transport spec allows on a refused HTTP request. */
export function refuse(res: ServerResponse, status: number, message: string, headers: Record<string, string> = {}): void {
  const body = JSON.stringify({ jsonrpc: '2.0', error: { code: status === 400 ? -32700 : -32000, message }, id: null });
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  res.end(body);
}

function bearer(req: IncomingMessage): string | undefined {
  const header = req.headers.authorization;
  return typeof header === 'string' && /^Bearer /i.test(header) ? header.slice(7).trim() : undefined;
}

async function readJsonBody(req: IncomingMessage): Promise<{ ok: true; value: unknown } | { ok: false; status: number; message: string }> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > MAX_BODY) return { ok: false, status: 413, message: `Messages are limited to ${String(MAX_BODY)} bytes.` };
    chunks.push(buffer);
  }
  try {
    return { ok: true, value: JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown };
  } catch {
    return { ok: false, status: 400, message: 'The body is not JSON.' };
  }
}

/**
 * The Streamable HTTP transport (MCP 2025-11-25, and stateless as 2026-07-28 asks): one `POST /mcp` per message,
 * answered with JSON. There are no sessions and no GET stream, so a fresh server answers each request.
 *
 * Before the SDK sees a request: it must arrive on a loopback socket, name a loopback Host (DNS rebinding), carry
 * no Origin or a loopback one, and carry the per-install token.
 */
export function createMcpHttpHandler(options: McpHttpOptions): (req: IncomingMessage, res: ServerResponse) => void {
  const tools = options.tools ?? MCP_TOOLS;
  return (req, res) => {
    void (async (): Promise<void> => {
      const path = new URL(req.url ?? '/', 'http://local').pathname;
      if (!isLoopback(req.socket.remoteAddress) || !isLoopback(req.socket.localAddress)) return refuse(res, 403, 'The MCP endpoint answers on this computer only.');
      if (!loopbackHost(req)) return refuse(res, 403, 'The Host header must be 127.0.0.1 or localhost.');
      const origin = req.headers.origin;
      if (origin !== undefined && !loopbackOrigin(origin)) return refuse(res, 403, 'Origin not allowed.');
      if (path !== MCP_PATH) return refuse(res, 404, 'Not found. The MCP endpoint is /mcp.');
      if (req.method !== 'POST') return refuse(res, 405, 'This server is stateless: send every message with POST.', { allow: 'POST' });
      const presented = bearer(req);
      // The shared token (kept for older setups) or the token of a named agent; a revoked agent's token is neither.
      const agent = sameToken(presented, options.token) ? undefined : options.agents?.authenticate(presented);
      if (agent === undefined && !sameToken(presented, options.token)) return refuse(res, 401, 'Missing or wrong MCP token.', { 'www-authenticate': 'Bearer' });
      options.connections?.record({ agentId: agent?.id ?? null, name: agent?.name ?? SHARED_TOKEN_NAME, transport: req.headers[TRANSPORT_HEADER] === 'stdio' ? 'stdio' : 'http' });
      // An agent may be narrower than the app's setting, never wider.
      const base = options.permissions();
      await answerMcp(req, res, agent === undefined ? base : narrow(base, { profile: agent.profile }), options.context, tools);
    })();
  };
}

/**
 * Answers one authenticated `POST` with a fresh MCP server: the client's own headers may narrow `base` (never widen
 * it), then the SDK reads the message. The loopback listener and the team server's `/b/<id>/__mcp` both call this.
 */
export async function answerMcp(req: IncomingMessage, res: ServerResponse, base: McpPermissions, context: ToolContext, tools: readonly McpTool[] = MCP_TOOLS): Promise<void> {
  const profile = req.headers[PROFILE_HEADER];
  if (profile !== undefined && !isProfile(profile)) return refuse(res, 400, `${PROFILE_HEADER} must be read-only, standard or full.`);
  const disabled = req.headers[DISABLE_TOOLS_HEADER];
  const permissions = narrow(base, { profile, disabled: typeof disabled === 'string' ? parseToolList(disabled) : [] });
  const body = await readJsonBody(req);
  if (!body.ok) return refuse(res, body.status, body.message);
  const server = createMcpServer({ ...context, permissions }, tools);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.once('close', () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, body.value);
  } catch {
    if (!res.headersSent) refuse(res, 500, 'Unexpected server error.');
  }
}

/** The MCP listener: its own server on 127.0.0.1, never on the backend's public port or a share link. */
export function createMcpListener(options: McpHttpOptions): Server {
  return createServer(createMcpHttpHandler(options));
}
