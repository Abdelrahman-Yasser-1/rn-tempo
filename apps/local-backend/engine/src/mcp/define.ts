import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import type { ZodRawShapeCompat } from '@modelcontextprotocol/sdk/server/zod-compat.js';
import { z } from 'zod';

import type { AdminAnswer, AdminClient } from './admin-client.ts';
import type { AgentActivityReport } from './activity.ts';
import { SnapshotFailed, type BatchTracker, type WriteBatch } from './batch.ts';
import type { McpPermissions } from './permissions.ts';

/**
 * What a tool may do. `read` changes nothing; `write` changes the backend in a way a snapshot undoes; `destructive`
 * deletes or replaces; `handlers` runs code in the backend; `external-http` reaches addresses outside the backend.
 */
export type ToolScope = 'read' | 'write' | 'destructive' | 'handlers' | 'external-http';

/** What a tool answers: a one-line summary, and the data behind it. */
export interface ToolAnswer {
  summary: string;
  data?: unknown;
  /** A snapshot that undoes this call, when the tool saved one itself instead of the batch. */
  undo?: string;
}

/** Thrown inside a tool to answer with an error the agent can read. */
export class ToolError extends Error {}

/** What every tool gets: the admin API, the batch tracker, and the backend's own address when the host knows it. */
export interface ToolContext {
  api: AdminClient;
  /** Saves the automatic snapshot before each batch of changes. One per backend, shared by every request. */
  batches: BatchTracker;
  /** Where the backend listens on this computer, such as `http://127.0.0.1:4010`. */
  baseUrl?: string;
  /** The backend's folder, for the tools that write files in it (handlers). Unset when the host has no folder. */
  dir?: string;
  /** The MCP home with the records of the backends that serve MCP (`home.ts`), for list_projects. Unset in tests. */
  home?: string;
  /** False leaves out the Agent activity feed: the team server's audit log already records every change under the key. Default true. */
  activity?: boolean;
}

/** A tool's context for one request: the shared context and that request's permissions. */
export interface RequestContext extends ToolContext {
  permissions: McpPermissions;
}

export interface McpTool {
  readonly name: string;
  readonly title: string;
  readonly scope: ToolScope;
  register(server: McpServer, context: RequestContext): void;
}

const UNDO_NOTE = 'Restoring this snapshot brings back the definition, data and files from before this batch. Scenario switches are not saved: switch them back by hand.';

/** Scopes whose tools change the backend, so they run inside a batch with a snapshot before it. */
const CHANGES: ReadonlySet<ToolScope> = new Set(['write', 'destructive', 'handlers']);

interface ToolDefinition<Shape extends z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  scope: ToolScope;
  /** False for a change that saves its own snapshot (a restore) or is one (creating a snapshot). Default true. */
  batch?: boolean;
  input: Shape;
  run(context: RequestContext, args: z.infer<z.ZodObject<Shape>>): Promise<ToolAnswer>;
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

/** Adds a tool call to the backend's Agent activity feed. The call's answer never waits for it or fails because of it. */
function report(context: RequestContext, entry: AgentActivityReport): void {
  if (context.activity === false) return;
  void context.api('POST', '/mcp/activity', entry).catch(() => undefined);
}

export function defineTool<Shape extends z.ZodRawShape>(definition: ToolDefinition<Shape>): McpTool {
  const schema = z.object(definition.input);
  const inputSchema: ZodRawShapeCompat = definition.input;
  return {
    name: definition.name,
    title: definition.title,
    scope: definition.scope,
    register(server, context) {
      server.registerTool(
        definition.name,
        { title: definition.title, description: definition.description, inputSchema, annotations: annotationsFor(definition.scope, definition.title) },
        // The SDK has already checked the arguments against the same shape; parsing again gives them their type.
        async (args: unknown): Promise<CallToolResult> => {
          let batch: WriteBatch | undefined;
          try {
            const parsed = schema.parse(args);
            batch = CHANGES.has(definition.scope) && definition.batch !== false ? await context.batches.before(context.api, definition.name) : undefined;
            const answer = await definition.run(context, parsed);
            const snapshot = answer.undo ?? batch?.snapshot;
            const undo = snapshot === undefined ? {} : { undo: { snapshot, note: UNDO_NOTE } };
            report(context, { tool: definition.name, title: definition.title, scope: definition.scope, ok: true, summary: answer.summary, ...(snapshot === undefined ? {} : { undo: snapshot }) });
            return { content: text({ summary: answer.summary, ...(answer.data === undefined ? {} : { data: answer.data }), ...undo }) };
          } catch (error) {
            const reason = error instanceof ToolError || error instanceof SnapshotFailed ? error.message : 'The backend could not be reached.';
            // A failed change may have changed part of the backend already, so its batch's snapshot is still the undo.
            report(context, { tool: definition.name, title: definition.title, scope: definition.scope, ok: false, summary: reason, ...(batch === undefined ? {} : { undo: batch.snapshot }) });
            return { isError: true, content: text({ summary: reason }) };
          }
        },
      );
    },
  };
}
