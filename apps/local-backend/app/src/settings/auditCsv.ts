import type { AuditEntry } from '../api/team';

const ACTOR_KINDS: Record<AuditEntry['actor']['kind'], string> = { account: 'person', key: 'API key', system: 'server' };

/** What kind of actor made a change, as the audit log names it: a person, an API key or the server itself. */
export const actorKind = (entry: AuditEntry): string => ACTOR_KINDS[entry.actor.kind];

/** The result column: the HTTP status, or Refused with it when the role was not enough. */
export const resultOf = (entry: AuditEntry): string => (entry.denied ? `Refused (${String(entry.status)})` : String(entry.status));

function cell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** The audit entries as CSV, one row each, newest first as the server lists them. The summary of a change stays out. */
export function auditCsv(entries: readonly AuditEntry[]): string {
  const rows = entries.map((entry) => [entry.at, entry.actor.label, actorKind(entry), entry.action, entry.target, resultOf(entry)]);
  return `${[['time', 'who', 'kind', 'action', 'target', 'result'], ...rows].map((row) => row.map(cell).join(',')).join('\n')}\n`;
}
