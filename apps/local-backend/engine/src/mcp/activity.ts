import { randomUUID } from 'node:crypto';

import type { AgentActivityEntry } from '../shared/admin-api.ts';
import type { ToolScope } from './define.ts';

/** How many tool calls the feed keeps: the newest win. The feed is for the session at hand, so it lives in memory. */
export const ACTIVITY_LIMIT = 200;
const SUMMARY_LIMIT = 300;
const SCOPES: ReadonlySet<string> = new Set<ToolScope>(['read', 'write', 'destructive', 'handlers', 'external-http']);

/** What a tool call reports to the feed. The engine adds the id and the time. */
export type AgentActivityReport = Omit<AgentActivityEntry, 'id' | 'at'>;

/** Checks a report sent to `POST /__admin/mcp/activity` and keeps only the fields the feed shows. */
export function parseActivityReport(value: unknown): AgentActivityReport | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const report = value as Record<string, unknown>;
  if (typeof report.tool !== 'string' || report.tool === '' || typeof report.title !== 'string') return undefined;
  if (typeof report.scope !== 'string' || !SCOPES.has(report.scope) || typeof report.ok !== 'boolean' || typeof report.summary !== 'string') return undefined;
  if (report.undo !== undefined && typeof report.undo !== 'string') return undefined;
  return {
    tool: report.tool.slice(0, 64),
    title: report.title.slice(0, 120),
    scope: report.scope as ToolScope,
    ok: report.ok,
    summary: report.summary.length <= SUMMARY_LIMIT ? report.summary : `${report.summary.slice(0, SUMMARY_LIMIT)}…`,
    ...(typeof report.undo === 'string' ? { undo: report.undo } : {}),
  };
}

/**
 * The Agent activity feed (T17.G4): every MCP tool call on this backend, newest first. A call that changed something
 * names the snapshot that undoes its batch, so the app can offer Undo. Kept in memory: a restart starts a new feed.
 */
export class AgentActivity {
  private readonly entries: AgentActivityEntry[] = [];
  private readonly now: () => Date;
  private readonly limit: number;

  constructor(options: { now?: () => Date; limit?: number } = {}) {
    this.now = options.now ?? (() => new Date());
    this.limit = options.limit ?? ACTIVITY_LIMIT;
  }

  record(report: AgentActivityReport): AgentActivityEntry {
    const entry: AgentActivityEntry = { id: randomUUID(), at: this.now().toISOString(), ...report };
    this.entries.unshift(entry);
    if (this.entries.length > this.limit) this.entries.length = this.limit;
    return entry;
  }

  list(limit = this.limit): AgentActivityEntry[] {
    return this.entries.slice(0, Math.max(0, limit));
  }
}
