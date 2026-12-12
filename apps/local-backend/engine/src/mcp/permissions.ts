import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ToolScope } from './tools.ts';

/** How much an agent may do, from least to most (research §2.2: Postman's minimal and full, WireMock's disable list). */
export const MCP_PROFILES = ['read-only', 'standard', 'full'] as const;
export type McpProfile = (typeof MCP_PROFILES)[number];

/** Codex and Cursor get `standard`: changes a snapshot undoes, but no deletes, no handler code and no outside hosts. */
export const DEFAULT_PROFILE: McpProfile = 'standard';

export const PROFILE_SCOPES: Readonly<Record<McpProfile, readonly ToolScope[]>> = {
  'read-only': ['read'],
  standard: ['read', 'write'],
  full: ['read', 'write', 'destructive', 'handlers', 'external-http'],
};

/** What one request may use: the scopes of its profile, minus the tools turned off by name. */
export interface McpPermissions {
  readonly profile: McpProfile;
  readonly scopes: ReadonlySet<ToolScope>;
  readonly disabled: ReadonlySet<string>;
}

/** The settings the app keeps for every backend on this computer, in `<mcp home>/settings.json`. */
export interface McpSettings {
  /** False keeps the MCP endpoint closed. Default true. */
  enabled: boolean;
  profile: McpProfile;
  disabledTools: string[];
}

export const SETTINGS_FILE = 'settings.json';

export class PermissionError extends Error {}

export function isProfile(value: unknown): value is McpProfile {
  return typeof value === 'string' && (MCP_PROFILES as readonly string[]).includes(value);
}

export function parseProfile(raw: string): McpProfile {
  if (!isProfile(raw)) throw new PermissionError(`Unknown profile "${raw}". Use ${MCP_PROFILES.join(', ')}.`);
  return raw;
}

/** `a,b , c` → `['a', 'b', 'c']`. */
export function parseToolList(raw: string): string[] {
  return raw
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');
}

export function permissionsFor(profile: McpProfile, disabled: Iterable<string> = []): McpPermissions {
  return { profile, scopes: new Set(PROFILE_SCOPES[profile]), disabled: new Set(disabled) };
}

/**
 * Narrows permissions and never widens them: the smaller profile wins and the disabled lists add up. A stdio client
 * attached to a running backend sends its flags this way, so `--profile read-only` works whatever the app allows.
 */
export function narrow(base: McpPermissions, limit: { profile?: McpProfile; disabled?: Iterable<string> }): McpPermissions {
  const profile = limit.profile !== undefined && MCP_PROFILES.indexOf(limit.profile) < MCP_PROFILES.indexOf(base.profile) ? limit.profile : base.profile;
  return permissionsFor(profile, [...base.disabled, ...(limit.disabled ?? [])]);
}

export function allows(permissions: McpPermissions, tool: { name: string; scope: ToolScope }): boolean {
  return permissions.scopes.has(tool.scope) && !permissions.disabled.has(tool.name);
}

/** The saved settings, or the defaults when there are none or the file is not valid. Read on every request, so a change applies at once. */
export function readMcpSettings(dir: string): McpSettings {
  try {
    const value = JSON.parse(readFileSync(join(dir, SETTINGS_FILE), 'utf8')) as { enabled?: unknown; profile?: unknown; disabledTools?: unknown };
    return {
      enabled: value.enabled !== false,
      profile: isProfile(value.profile) ? value.profile : DEFAULT_PROFILE,
      disabledTools: Array.isArray(value.disabledTools) ? value.disabledTools.filter((name): name is string => typeof name === 'string') : [],
    };
  } catch {
    return { enabled: true, profile: DEFAULT_PROFILE, disabledTools: [] };
  }
}

/** Checks a change to the settings (`PUT /__admin/mcp/settings`): every field is optional, and a wrong one is an error. */
export function parseSettingsChange(value: unknown): Partial<McpSettings> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new PermissionError('Send the settings as a JSON object.');
  const change = value as Record<string, unknown>;
  const result: Partial<McpSettings> = {};
  if (change.enabled !== undefined) {
    if (typeof change.enabled !== 'boolean') throw new PermissionError('enabled must be true or false.');
    result.enabled = change.enabled;
  }
  if (change.profile !== undefined) result.profile = parseProfile(String(change.profile));
  if (change.disabledTools !== undefined) {
    if (!Array.isArray(change.disabledTools) || !change.disabledTools.every((name) => typeof name === 'string')) throw new PermissionError('disabledTools must be a list of tool names.');
    result.disabledTools = [...new Set(change.disabledTools.map((name) => name.trim()).filter((name) => name !== ''))];
  }
  return result;
}

/** Saves the settings for every backend on this computer, replacing the file in one step. */
export function writeMcpSettings(dir: string, settings: McpSettings): void {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, SETTINGS_FILE);
  const temp = `${file}.${String(process.pid)}.tmp`;
  writeFileSync(temp, `${JSON.stringify(settings, null, 2)}\n`, { mode: 0o600 });
  renameSync(temp, file);
}

export function permissionsFromSettings(settings: McpSettings): McpPermissions {
  return permissionsFor(settings.profile, settings.disabledTools);
}
