import type { AdminRoute } from './admin.ts';
import { jsonReply, problemReply, readJson, type Reply } from './http.ts';
import { parseActivityReport, type AgentActivity } from './mcp/activity.ts';
import { AgentListBusyError, AgentNameError, parseAgentName, type AgentRegistry, type McpConnections } from './mcp/agents.ts';
import { readOrCreateToken } from './mcp/home.ts';
import { allows, parseProfile, parseSettingsChange, PermissionError, permissionsFromSettings, readMcpSettings, writeMcpSettings } from './mcp/permissions.ts';
import { MCP_TOOLS } from './mcp/tools.ts';
import type { AgentActivityList, McpAgentCreated, McpSettingsInfo, McpStatus, McpToken } from './shared/admin-api.ts';

/** What the MCP routes need from the running backend. */
export interface McpControl {
  /** The MCP home: token, settings and running records. Unset where the backend can't serve MCP. */
  home: string | undefined;
  /** Why MCP is not available, when `home` is unset. */
  unavailable?: string;
  dir: string;
  /** The endpoint's address while it is open. */
  url(): string | null;
  /** Opens or closes the endpoint after `enabled` changed. */
  apply(settings: McpSettingsInfo): Promise<void>;
  activity: AgentActivity;
  /** The named agent tokens. Unset where the backend can't serve MCP. */
  agents?: AgentRegistry;
  /** Who has called this backend's MCP endpoint since it started. */
  connections?: McpConnections;
}

/**
 * The AI & MCP page (T17.G4): the endpoint and its settings, the token, and the Agent activity feed. The settings and
 * the token belong to this computer, not one backend, so only the owner (the person at the app) reaches them.
 */
export function adminMcpRoutes(control: McpControl, errorReply: (error: unknown) => Reply): AdminRoute[] {
  const status = (): McpStatus => {
    const settings = control.home === undefined ? { enabled: false, profile: 'read-only' as const, disabledTools: [] } : readMcpSettings(control.home);
    const permissions = permissionsFromSettings(settings);
    return {
      available: control.home !== undefined,
      ...(control.home === undefined ? { reason: control.unavailable ?? 'This backend does not serve MCP.' } : {}),
      url: control.url(),
      dir: control.dir,
      settings,
      tools: MCP_TOOLS.map((tool) => ({ name: tool.name, title: tool.title, scope: tool.scope, allowed: allows(permissions, tool) })),
    };
  };
  const unavailable = (): Reply => problemReply(409, { detail: control.unavailable ?? 'This backend does not serve MCP.' });
  return [
    { method: 'GET', pattern: '/mcp', handler: () => jsonReply(200, status()) },
    {
      method: 'PUT',
      pattern: '/mcp/settings',
      handler: async (ctx) => {
        if (control.home === undefined) return unavailable();
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        try {
          const change = parseSettingsChange(parsed.value);
          const known = new Set(MCP_TOOLS.map((tool) => tool.name));
          const unknown = (change.disabledTools ?? []).filter((name) => !known.has(name));
          if (unknown.length > 0) return problemReply(400, { detail: `No tool named ${unknown.map((name) => `"${name}"`).join(', ')}.` });
          const settings = { ...readMcpSettings(control.home), ...change };
          writeMcpSettings(control.home, settings);
          await control.apply(settings);
          return jsonReply(200, status());
        } catch (error) {
          return error instanceof PermissionError ? problemReply(400, { detail: error.message }) : errorReply(error);
        }
      },
    },
    {
      method: 'GET',
      pattern: '/mcp/token',
      handler: () => (control.home === undefined ? unavailable() : jsonReply(200, { token: readOrCreateToken(control.home) } satisfies McpToken)),
    },
    // ---- a token for each agent (T17.M19)
    { method: 'GET', pattern: '/mcp/agents', handler: () => (control.agents === undefined ? unavailable() : jsonReply(200, control.agents.list())) },
    {
      method: 'POST',
      pattern: '/mcp/agents',
      handler: (ctx) => {
        if (control.agents === undefined || control.home === undefined) return unavailable();
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        try {
          const input = typeof parsed.value === 'object' && parsed.value !== null && !Array.isArray(parsed.value) ? (parsed.value as Record<string, unknown>) : {};
          const name = parseAgentName(input.name);
          const profile = input.profile === undefined ? readMcpSettings(control.home).profile : parseProfile(String(input.profile));
          return jsonReply(201, control.agents.create(name, profile) satisfies McpAgentCreated, { 'cache-control': 'no-store' });
        } catch (error) {
          if (error instanceof AgentListBusyError) return problemReply(503, { detail: error.message, headers: { 'retry-after': '1' } });
          return error instanceof AgentNameError || error instanceof PermissionError ? problemReply(400, { detail: error.message }) : errorReply(error);
        }
      },
    },
    {
      method: 'DELETE',
      pattern: '/mcp/agents/:id',
      handler: (_ctx, params) => {
        if (control.agents === undefined) return unavailable();
        try {
          return control.agents.revoke(params.id ?? '') ? jsonReply(200, { ok: true, id: params.id ?? '' }) : problemReply(404, { detail: `No agent "${params.id ?? ''}".` });
        } catch (error) {
          return error instanceof AgentListBusyError ? problemReply(503, { detail: error.message, headers: { 'retry-after': '1' } }) : errorReply(error);
        }
      },
    },
    { method: 'GET', pattern: '/mcp/connections', handler: () => jsonReply(200, control.connections?.list() ?? []) },
    {
      method: 'GET',
      pattern: '/mcp/activity',
      handler: (ctx) => {
        const limit = Number(ctx.query.get('limit') ?? '');
        return jsonReply(200, { entries: control.activity.list(Number.isInteger(limit) && limit > 0 ? limit : undefined) } satisfies AgentActivityList);
      },
    },
    {
      // The MCP tools report each call here; nothing else should.
      method: 'POST',
      pattern: '/mcp/activity',
      handler: (ctx) => {
        const parsed = readJson(ctx);
        if (!parsed.ok) return parsed.reply;
        const report = parseActivityReport(parsed.value);
        if (report === undefined) return problemReply(400, { detail: 'Send tool, title, scope, ok and summary, and undo when there is one.' });
        return jsonReply(201, control.activity.record(report));
      },
    },
  ];
}
