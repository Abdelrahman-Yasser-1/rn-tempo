import type { IncomingMessage, ServerResponse } from 'node:http';

import type { ApiKeyScope } from '../roles.ts';
import type { AdminClient } from './admin-client.ts';
import type { BatchTracker } from './batch.ts';
import { answerMcp, refuse } from './http.ts';
import { permissionsFor, type McpPermissions } from './permissions.ts';

/** Where a team backend's MCP endpoint lives, under its public prefix: `/b/<id>/__mcp`. */
export const TEAM_MCP_PATH = '/__mcp';

/**
 * What an API key may do over MCP. An admin key gets the standard profile (changes a snapshot undoes, but no deletes,
 * handler code or outside hosts), a read-definition key the read-only one. Other scopes get no MCP at all.
 */
export function teamPermissions(scope: ApiKeyScope): McpPermissions | undefined {
  if (scope === 'admin') return permissionsFor('standard');
  if (scope === 'read-definition') return permissionsFor('read-only');
  return undefined;
}

/**
 * An admin client that calls the team server's own admin route for one backend with the caller's API key, over
 * loopback. The key's own scope applies to every call, and the audit log records each change under the key.
 */
export function teamAdminClient(origin: string, backendId: string, key: string): AdminClient {
  const base = `${origin}/__admin/b/${encodeURIComponent(backendId)}`;
  return async (method, path, body) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { authorization: `Bearer ${key}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      redirect: 'error',
    });
    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = text === '' ? undefined : (JSON.parse(text) as unknown);
    } catch {
      parsed = text;
    }
    return { status: response.status, body: parsed };
  };
}

/** The address the team server reaches itself on: loopback when it listens on every interface, else its own host. */
export function selfOrigin(host: string, port: number): string {
  if (host === '0.0.0.0' || host === '' || host === '127.0.0.1' || host === 'localhost') return `http://127.0.0.1:${String(port)}`;
  if (host === '::' || host === '::1') return `http://[::1]:${String(port)}`;
  return `http://${host.includes(':') ? `[${host}]` : host}:${String(port)}`;
}

export interface TeamMcpRequest {
  backendId: string;
  /** The verified key's scope and its raw value, which the tools send on to the admin route. */
  scope: ApiKeyScope;
  key: string;
  /** Where the team server reaches itself (`selfOrigin`). */
  origin: string;
  /** The backend's public address, such as `https://mocks.example.com/b/demo`, for `status`. */
  baseUrl?: string;
  /** One tracker per backend, shared by every request, so a batch of changes gets one snapshot. */
  batches: BatchTracker;
}

/** Answers `POST /b/<id>/__mcp` for a request whose API key the team server has already checked. */
export async function answerTeamMcp(req: IncomingMessage, res: ServerResponse, request: TeamMcpRequest): Promise<void> {
  if (req.method !== 'POST') return refuse(res, 405, 'This server is stateless: send every message with POST.', { allow: 'POST' });
  const permissions = teamPermissions(request.scope);
  if (permissions === undefined) return refuse(res, 403, 'MCP needs an API key with the admin or read-definition scope.');
  await answerMcp(req, res, permissions, {
    api: teamAdminClient(request.origin, request.backendId, request.key),
    batches: request.batches,
    ...(request.baseUrl === undefined ? {} : { baseUrl: request.baseUrl }),
    activity: false,
  });
}
