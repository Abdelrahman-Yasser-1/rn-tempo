import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { McpAgent, McpConnection } from '../shared/admin-api.ts';
import { DEFAULT_PROFILE, isProfile, type McpProfile } from './permissions.ts';

/** The agent tokens, next to the shared token and the settings in the MCP home. */
export const AGENTS_FILE = 'agents.json';
/** A connection counts as live when the agent was seen this recently. */
export const LIVE_WINDOW_MS = 60_000;
/** `lastUsedAt` is saved at most this often per agent, so a busy agent does not rewrite the file on every call. */
const TOUCH_EVERY_MS = 5_000;
const NAME_MAX = 64;
/** Connections the engine remembers (the oldest are dropped). */
const MAX_CONNECTIONS = 100;

interface StoredAgent {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  profile: McpProfile;
  /** sha256 of the token, hex. The token itself is shown once and never kept. */
  hash: string;
}

const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');

export class AgentNameError extends Error {}

const isStored = (value: unknown): value is StoredAgent => {
  if (typeof value !== 'object' || value === null) return false;
  const agent = value as Record<string, unknown>;
  return typeof agent.id === 'string' && typeof agent.name === 'string' && typeof agent.createdAt === 'string' && (agent.lastUsedAt === null || typeof agent.lastUsedAt === 'string') && isProfile(agent.profile) && typeof agent.hash === 'string';
};

/** A name for the agents list: trimmed, one line, 1 to 64 characters. */
export function parseAgentName(value: unknown): string {
  if (typeof value !== 'string') throw new AgentNameError('Send a name for the agent.');
  const name = value.trim();
  if (name === '' || name.length > NAME_MAX || /[\u0000-\u001f\u007f]/.test(name)) throw new AgentNameError(`The name is 1 to ${String(NAME_MAX)} characters on one line.`);
  return name;
}

/**
 * A named token for each AI agent (T17.M19), kept in `<mcp home>/agents.json` (0600). Only a hash of each token is
 * stored; the token is shown once, when the agent is made. The file belongs to this computer, so every backend on it
 * reads the same list, and a revoked token stops working on all of them at the next request. The shared token
 * (`home.ts`) keeps working beside these.
 */
export class AgentRegistry {
  private readonly dir: string;
  private readonly now: () => Date;
  private readonly touched = new Map<string, number>();

  constructor(dir: string, now: () => Date = () => new Date()) {
    this.dir = dir;
    this.now = now;
  }

  private read(): StoredAgent[] {
    try {
      const value: unknown = JSON.parse(readFileSync(join(this.dir, AGENTS_FILE), 'utf8'));
      const list = typeof value === 'object' && value !== null ? (value as { agents?: unknown }).agents : undefined;
      return Array.isArray(list) ? list.filter(isStored) : [];
    } catch {
      return [];
    }
  }

  private write(agents: StoredAgent[]): void {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const file = join(this.dir, AGENTS_FILE);
    const temp = `${file}.${String(process.pid)}.tmp`;
    writeFileSync(temp, `${JSON.stringify({ agents }, null, 2)}\n`, { mode: 0o600 });
    chmodSync(temp, 0o600);
    renameSync(temp, file);
  }

  list(): McpAgent[] {
    return this.read().map(({ hash: _hash, ...agent }) => agent);
  }

  /** Makes an agent and its token. `profile` defaults to `defaultProfile` (the saved MCP profile). */
  create(name: string, profile: McpProfile = DEFAULT_PROFILE): { id: string; name: string; token: string } {
    const token = `agt_${randomBytes(32).toString('hex')}`;
    const agent: StoredAgent = { id: randomUUID(), name, createdAt: this.now().toISOString(), lastUsedAt: null, profile, hash: hashOf(token) };
    this.write([...this.read(), agent]);
    return { id: agent.id, name, token };
  }

  /** Removes the agent: its token stops working at once. False when there is no such agent. */
  revoke(id: string): boolean {
    const agents = this.read();
    const kept = agents.filter((agent) => agent.id !== id);
    if (kept.length === agents.length) return false;
    this.write(kept);
    this.touched.delete(id);
    return true;
  }

  /** The agent a presented token belongs to (and the moment it was used is saved), or `undefined` for any other token. */
  authenticate(token: string | undefined): McpAgent | undefined {
    if (token === undefined || !token.startsWith('agt_')) return undefined;
    const want = Buffer.from(hashOf(token));
    const found = this.read().find((agent) => {
      const have = Buffer.from(agent.hash);
      return have.length === want.length && timingSafeEqual(have, want);
    });
    if (found === undefined) return undefined;
    const at = this.now();
    const last = this.touched.get(found.id);
    if (found.lastUsedAt === null || last === undefined || at.getTime() - last >= TOUCH_EVERY_MS) {
      this.touched.set(found.id, at.getTime());
      // Re-read so a change made since (a revoke, another backend's touch) is not undone.
      const current = this.read();
      if (current.some((agent) => agent.id === found.id)) this.write(current.map((agent) => (agent.id === found.id ? { ...agent, lastUsedAt: at.toISOString() } : agent)));
    }
    const { hash: _hash, ...info } = found;
    return { ...info, lastUsedAt: at.toISOString() };
  }
}

/** Who has called this backend's MCP endpoint, in memory: a restart starts the list again. */
export class McpConnections {
  private readonly seen = new Map<string, Omit<McpConnection, 'live'>>();
  private readonly now: () => Date;

  constructor(now: () => Date = () => new Date()) {
    this.now = now;
  }

  /** Notes a call. `agentId` is `null` for the shared token. */
  record(who: { agentId: string | null; name: string; transport: 'http' | 'stdio' }): void {
    const key = `${who.agentId ?? 'shared'}:${who.transport}`;
    this.seen.delete(key);
    this.seen.set(key, { agentId: who.agentId, name: who.name, transport: who.transport, lastSeenAt: this.now().toISOString() });
    while (this.seen.size > MAX_CONNECTIONS) {
      const oldest = this.seen.keys().next().value;
      if (oldest === undefined) break;
      this.seen.delete(oldest);
    }
  }

  /** Newest first. `live` means seen in the last 60 seconds. */
  list(): McpConnection[] {
    const at = this.now().getTime();
    return [...this.seen.values()].reverse().map((entry) => ({ ...entry, live: at - Date.parse(entry.lastSeenAt) < LIVE_WINDOW_MS }));
  }
}
