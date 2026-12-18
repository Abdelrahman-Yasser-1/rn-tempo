import { resolve } from 'node:path';
import type { Readable, Writable } from 'node:stream';

import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { isJSONRPCRequest, type JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js';

import { sameToken } from '../admin.ts';
import { startBackend } from '../app.ts';
import { BRAND } from '../brand.ts';
import { DefinitionError } from '../schema.ts';
import { AgentRegistry } from './agents.ts';
import { httpAdminClient } from './admin-client.ts';
import { BatchTracker } from './batch.ts';
import { listRunning, mcpHomeDir, readOrCreateToken, type RunningBackendRecord } from './home.ts';
import { DISABLE_TOOLS_HEADER, PROFILE_HEADER, TRANSPORT_HEADER } from './http.ts';
import { narrow, permissionsFor, readMcpSettings, type McpProfile } from './permissions.ts';
import { createMcpServer } from './server.ts';

export interface StdioOptions {
  /** A backend folder: attach to it when it runs, or serve it headless when it does not. */
  dir?: string;
  /** The name or folder of a running backend to attach to. */
  backend?: string;
  /** The MCP home folder (tests); defaults to `~/.tempo-local-backend/mcp`. */
  home?: string;
  /** Attached: narrows the profile the running backend allows, never widens it. Headless: replaces the saved profile. */
  profile?: McpProfile;
  /** Tools to turn off by name, on top of the ones the app turns off. */
  disableTools?: readonly string[];
  /** The token of a named agent (made in the app). Without it the shared token is used. */
  token?: string;
  stdin?: Readable;
  stdout?: Writable;
}

export interface StdioSession {
  /** `attach` when it relays to a running backend, `headless` when it serves the folder itself. */
  mode: 'attach' | 'headless';
  name: string;
  close(): Promise<void>;
}

/** Picks the running backend to attach to, or undefined to serve `dir` headless. Throws when the choice is unclear. */
export function chooseBackend(running: readonly RunningBackendRecord[], options: { dir?: string; backend?: string }): RunningBackendRecord | undefined {
  if (options.dir !== undefined) return running.find((record) => record.dir === resolve(options.dir ?? '.'));
  const wanted = options.backend;
  if (wanted !== undefined) {
    const found = running.find((record) => record.name === wanted || record.dir === resolve(wanted));
    if (found !== undefined) return found;
    throw new DefinitionError(`No running backend called "${wanted}". Running: ${running.map((record) => record.name).join(', ') || 'none'}.`);
  }
  if (running.length === 1) return running[0];
  if (running.length === 0) throw new DefinitionError(`No backend is running. Start one in ${BRAND.product.name}, or pass a backend folder to serve it here.`);
  throw new DefinitionError(`Several backends are running (${running.map((record) => record.name).join(', ')}). Choose one with --backend <name>.`);
}

/** An error answer for a request the relay could not deliver, so the client does not wait forever. */
function undelivered(message: JSONRPCMessage, reason: string): JSONRPCMessage | undefined {
  if (!isJSONRPCRequest(message)) return undefined;
  return { jsonrpc: '2.0', id: message.id, error: { code: -32000, message: reason } };
}

/** The running backend a successful switch_project answer points at, if any. */
function switchTarget(message: JSONRPCMessage, running: readonly RunningBackendRecord[]): RunningBackendRecord | undefined {
  const result = (message as { result?: { isError?: boolean; content?: { type?: string; text?: string }[] } }).result;
  if (result === undefined || result.isError === true) return undefined;
  try {
    const body = JSON.parse(result.content?.[0]?.text ?? '') as { data?: { switchTo?: unknown } };
    const url = body.data?.switchTo;
    // Only a backend the home folder lists, so an answer can never point the relay anywhere else.
    return typeof url === 'string' ? running.find((record) => record.url === url) : undefined;
  } catch {
    return undefined;
  }
}

/** The same tool answer with another summary. */
function withSummary(message: JSONRPCMessage, summary: string): JSONRPCMessage {
  const result = (message as unknown as { result: { content: { type: string; text: string }[] } }).result;
  const body = JSON.parse(result.content[0]?.text ?? '{}') as Record<string, unknown>;
  return { ...message, result: { ...result, content: [{ type: 'text', text: JSON.stringify({ ...body, summary }) }] } } as JSONRPCMessage;
}

/**
 * the `mcp` command: MCP over stdio. It relays to a running backend's Streamable HTTP endpoint with the per-install token,
 * so the agent drives the same live backend the app shows. With a folder that no engine serves, it starts the backend
 * in this process (on free loopback ports) and serves its tools directly.
 */
export async function runMcpStdio(options: StdioOptions = {}): Promise<StdioSession> {
  const home = options.home ?? mcpHomeDir();
  const record = chooseBackend(listRunning(home), options);
  const local = new StdioServerTransport(options.stdin, options.stdout);
  if (record !== undefined) {
    const headers: Record<string, string> = { authorization: `Bearer ${options.token ?? readOrCreateToken(home)}`, [TRANSPORT_HEADER]: 'stdio' };
    if (options.profile !== undefined) headers[PROFILE_HEADER] = options.profile;
    if (options.disableTools !== undefined && options.disableTools.length > 0) headers[DISABLE_TOOLS_HEADER] = options.disableTools.join(',');
    let current = record;
    let remote = new StreamableHTTPClientTransport(new URL(record.url), { requestInit: { headers } });
    /** Ids of switch_project calls on their way, to move the relay when one answers. */
    const switching = new Set<string | number>();
    const wire = (transport: StreamableHTTPClientTransport): void => {
      transport.onmessage = (message) => {
        if ('id' in message && message.id !== undefined && switching.delete(message.id)) {
          void moveTo(message)
            .catch(() => ({ answer: message, moved: false }))
            .then(async ({ answer, moved }) => {
              await local.send(answer);
              // The other backend may allow other tools, so the agent should list them again.
              if (moved) await local.send({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' });
            });
          return;
        }
        void local.send(message);
      };
      transport.onerror = (error) => void process.stderr.write(`mcp relay: ${error.message}\n`);
    };
    /** Follows a switch_project answer: relays to the backend it names from now on and rewrites the answer to say so. */
    const moveTo = async (message: JSONRPCMessage): Promise<{ answer: JSONRPCMessage; moved: boolean }> => {
      const target = switchTarget(message, listRunning(home));
      if (target === undefined || target.url === current.url) return { answer: message, moved: false };
      const next = new StreamableHTTPClientTransport(new URL(target.url), { requestInit: { headers } });
      wire(next);
      await next.start();
      const previous = remote;
      remote = next;
      current = target;
      void previous.close();
      return { answer: withSummary(message, `This session now drives ${target.name}.`), moved: true };
    };
    wire(remote);
    local.onmessage = (message) => {
      if (isJSONRPCRequest(message) && message.method === 'tools/call' && (message.params as { name?: unknown } | undefined)?.name === 'switch_project') switching.add(message.id);
      remote.send(message).catch((error: unknown) => {
        const answer = undelivered(message, `${current.name} did not answer: ${error instanceof Error ? error.message : String(error)}`);
        if (answer !== undefined) void local.send(answer);
      });
    };
    await remote.start();
    await local.start();
    return {
      mode: 'attach',
      get name() {
        return current.name;
      },
      close: async () => {
        await local.close();
        await remote.close();
      },
    };
  }
  if (options.dir === undefined) throw new DefinitionError('No backend folder to serve.');
  // Serving the folder here must be as strict as the running engine: a named agent's token is checked (a revoked or
  // unknown one is refused) and narrows what it may do, and handlers run only in a folder somebody trusted.
  let agentProfile: McpProfile | undefined;
  if (options.token !== undefined) {
    if (!sameToken(options.token, readOrCreateToken(home))) {
      const agent = new AgentRegistry(home).authenticate(options.token);
      if (agent === undefined) throw new DefinitionError('The agent token was refused: it is revoked or unknown. Make a new agent in the app.');
      agentProfile = agent.profile;
    }
  }
  const running = await startBackend(options.dir, { host: '127.0.0.1', port: 0, requireTrust: true });
  const api = httpAdminClient(`http://127.0.0.1:${String(running.admin.port)}`, running.admin.token);
  const settings = readMcpSettings(home);
  const permissions = narrow(permissionsFor(options.profile ?? settings.profile, [...settings.disabledTools, ...(options.disableTools ?? [])]), agentProfile === undefined ? {} : { profile: agentProfile });
  const server = createMcpServer({ api, batches: new BatchTracker(), permissions, baseUrl: `${running.scheme}://127.0.0.1:${String(running.port)}`, dir: running.engine.folder.dir, home });
  await server.connect(local);
  return {
    mode: 'headless',
    name: running.engine.definition.name,
    close: async () => {
      await server.close();
      await running.stop();
    },
  };
}
