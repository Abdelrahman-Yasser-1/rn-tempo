import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import type { ZodRawShapeCompat } from '@modelcontextprotocol/sdk/server/zod-compat.js';
import { z } from 'zod';

import type { EngineInfo, Stats } from '../shared/admin-api.ts';
import type { AdminAnswer, AdminClient } from './admin-client.ts';

/**
 * What a tool may do. `read` changes nothing; `write` changes the backend in a way a snapshot undoes; `destructive`
 * deletes or replaces; `handlers` runs code in the backend; `external-http` reaches addresses outside the backend.
 */
export type ToolScope = 'read' | 'write' | 'destructive' | 'handlers' | 'external-http';

/** What a tool answers: a one-line summary, and the data behind it. */
export interface ToolAnswer {
  summary: string;
  data?: unknown;
}

/** Thrown inside a tool to answer with an error the agent can read. */
export class ToolError extends Error {}

/** What every tool gets: the admin API, and the backend's own address when the host knows it. */
export interface ToolContext {
  api: AdminClient;
  /** Where the backend listens on this computer, such as `http://127.0.0.1:4010`. */
  baseUrl?: string;
}

export interface McpTool {
  readonly name: string;
  readonly scope: ToolScope;
  register(server: McpServer, context: ToolContext): void;
}

interface ToolDefinition<Shape extends z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  scope: ToolScope;
  input: Shape;
  run(context: ToolContext, args: z.infer<z.ZodObject<Shape>>): Promise<ToolAnswer>;
}

/** The MCP hints for a scope: only `read` tools are read-only, and only `destructive` ones are destructive. */
export function annotationsFor(scope: ToolScope, title: string): ToolAnnotations {
  return {
    title,
    readOnlyHint: scope === 'read',
    destructiveHint: scope === 'destructive',
    idempotentHint: scope === 'read',
    openWorldHint: scope === 'external-http',
  };
}

const text = (value: unknown): CallToolResult['content'] => [{ type: 'text', text: JSON.stringify(value) }];

/** The problem+json detail of a failed admin call, or a plain sentence when there is none. */
function failure(answer: AdminAnswer): string {
  const body = answer.body;
  if (typeof body === 'object' && body !== null && typeof (body as { detail?: unknown }).detail === 'string') return (body as { detail: string }).detail;
  return `The backend answered ${String(answer.status)}.`;
}

/** Calls the admin API and returns the body, or throws a `ToolError` with the backend's own reason. */
export async function admin(api: AdminClient, method: string, path: string, body?: unknown): Promise<unknown> {
  const answer = await api(method, path, body);
  if (answer.status >= 400) throw new ToolError(failure(answer));
  return answer.body;
}

export function defineTool<Shape extends z.ZodRawShape>(definition: ToolDefinition<Shape>): McpTool {
  const schema = z.object(definition.input);
  const inputSchema: ZodRawShapeCompat = definition.input;
  return {
    name: definition.name,
    scope: definition.scope,
    register(server, context) {
      server.registerTool(
        definition.name,
        { title: definition.title, description: definition.description, inputSchema, annotations: annotationsFor(definition.scope, definition.title) },
        // The SDK has already checked the arguments against the same shape; parsing again gives them their type.
        async (args: unknown): Promise<CallToolResult> => {
          try {
            const answer = await definition.run(context, schema.parse(args));
            return { content: text({ summary: answer.summary, ...(answer.data === undefined ? {} : { data: answer.data }) }) };
          } catch (error) {
            const reason = error instanceof ToolError ? error.message : 'The backend could not be reached.';
            return { isError: true, content: text({ summary: reason }) };
          }
        },
      );
    },
  };
}

interface EndpointSummary {
  id?: unknown;
  method?: unknown;
  path?: unknown;
  scenarios?: unknown;
  handler?: unknown;
}

/** The tools of T17.G1: enough to see that an agent is connected to the right backend. Phase G2 adds the rest. */
export const CORE_TOOLS: readonly McpTool[] = [
  defineTool({
    name: 'status',
    title: 'Backend status',
    description: 'The backend this server controls: its name, base URL, when it started, request counts and whether the last reload of backend.json failed.',
    scope: 'read',
    input: {},
    async run({ api, baseUrl: known }) {
      const info = (await admin(api, 'GET', '/info')) as EngineInfo;
      const stats = (await admin(api, 'GET', '/stats')) as Stats;
      const baseUrl = known ?? `${info.https ? 'https' : 'http'}://127.0.0.1:${String(info.port)}`;
      const broken = info.lastReloadError === null ? '' : ' The last edit of backend.json did not load.';
      return { summary: `${info.name} runs at ${baseUrl}.${broken}`, data: { ...info, baseUrl, stats } };
    },
  }),
  defineTool({
    name: 'list_endpoints',
    title: 'List endpoints',
    description: 'Every endpoint of the backend with its id, method, path, scenario names and whether a handler answers it.',
    scope: 'read',
    input: {},
    async run({ api }) {
      const endpoints = (await admin(api, 'GET', '/endpoints')) as EndpointSummary[];
      const rows = endpoints.map((endpoint) => ({
        id: endpoint.id,
        method: endpoint.method,
        path: endpoint.path,
        scenarios: typeof endpoint.scenarios === 'object' && endpoint.scenarios !== null ? Object.keys(endpoint.scenarios) : [],
        handler: endpoint.handler !== undefined,
      }));
      return { summary: `${String(rows.length)} endpoint${rows.length === 1 ? '' : 's'}.`, data: rows };
    },
  }),
];
