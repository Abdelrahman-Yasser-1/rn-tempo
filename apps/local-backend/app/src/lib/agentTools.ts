import type { McpProfileName, McpToolScope } from '../api/admin-api.gen';

/** The scopes each profile allows, as the engine decides them (`PROFILE_SCOPES` in engine/src/mcp/permissions.ts). */
const PROFILE_SCOPES: Record<McpProfileName, readonly McpToolScope[]> = {
  'read-only': ['read'],
  standard: ['read', 'write'],
  full: ['read', 'write', 'destructive', 'handlers', 'external-http'],
};

/** The tools a profile gives an agent, so a chip row can show them before the token is made. */
export function toolsForProfile<T extends { scope: McpToolScope }>(profile: McpProfileName, tools: readonly T[]): T[] {
  return tools.filter((tool) => PROFILE_SCOPES[profile].includes(tool.scope));
}

/** "just now", "2 min ago", "3 h ago" or "5 days ago"; "never used" for a token no one has used. */
export function usedText(at: string | null, now: Date = new Date()): string {
  if (at === null) return 'never used';
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(at).getTime()) / 60_000));
  if (minutes < 1) return 'used just now';
  if (minutes < 60) return `used ${String(minutes)} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `used ${String(hours)} h ago`;
  const days = Math.floor(hours / 24);
  return `used ${String(days)} ${days === 1 ? 'day' : 'days'} ago`;
}
