import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { chmodSync, closeSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { McpAgent, McpConnection } from '../shared/admin-api.ts';
import { DEFAULT_PROFILE, isProfile, type McpProfile } from './permissions.ts';

/** The agent tokens, next to the shared token and the settings in the MCP home. */
export const AGENTS_FILE = 'agents.json';
/** When each agent last called, by agent id. Never read for authentication, so a stale write here cannot bring a token back. */
export const USAGE_FILE = 'agents-usage.json';
const LOCK_FILE = 'agents.lock';
/** A lock older than this was left by a crashed process and is taken over. */
const STALE_LOCK_MS = 5_000;
/** How long a writer waits for the lock before failing: past the stale window. */
const LOCK_WAIT_MS = STALE_LOCK_MS + 2_000;

/** Lock timing; tests shorten it. `waitMs` must stay above `staleMs`. */
export interface LockTiming {
  staleMs: number;
  waitMs: number;
}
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
  profile: McpProfile;
  /** sha256 of the token, hex. The token itself is shown once and never kept. */
  hash: string;
}

const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');

export class AgentNameError extends Error {}
/** The token list is locked by another writer and stayed locked. */
export class AgentListBusyError extends Error {}

type Usage = Record<string, string>;

const isStored = (value: unknown): value is StoredAgent => {
  if (typeof value !== 'object' || value === null) return false;
  const agent = value as Record<string, unknown>;
  return typeof agent.id === 'string' && typeof agent.name === 'string' && typeof agent.createdAt === 'string' && isProfile(agent.profile) && typeof agent.hash === 'string';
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
  private readonly timing: LockTiming;

  constructor(dir: string, now: () => Date = () => new Date(), timing: LockTiming = { staleMs: STALE_LOCK_MS, waitMs: LOCK_WAIT_MS }) {
    this.dir = dir;
    this.now = now;
    this.timing = timing;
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

  private readUsage(): Usage {
    try {
      const value: unknown = JSON.parse(readFileSync(join(this.dir, USAGE_FILE), 'utf8'));
      return typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) : {};
    } catch {
      return {};
    }
  }

  private writeFile(name: string, value: unknown): void {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const file = join(this.dir, name);
    const temp = `${file}.${String(process.pid)}.tmp`;
    writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
    chmodSync(temp, 0o600);
    renameSync(temp, file);
  }

  /**
   * Changes the token list under a lock file, so two writers (this process or another backend's) never both read the old
   * list and each write back a version without the other's change. The read and the write happen inside the lock.
   */
  private change(edit: (agents: StoredAgent[]) => StoredAgent[]): void {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const lock = join(this.dir, LOCK_FILE);
    let held = false;
    // Wait longer than the stale-lock takeover (5 s) so a crashed writer's lock is always cleared before giving up.
    const deadline = Date.now() + this.timing.waitMs;
    while (!held && Date.now() < deadline) {
      try {
        closeSync(openSync(lock, 'wx', 0o600));
        held = true;
      } catch {
        try {
          if (Date.now() - statSync(lock).mtimeMs > this.timing.staleMs) rmSync(lock, { force: true });
        } catch {
          // Released meanwhile.
        }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
      }
    }
    // Never write without the lock: that is the race the lock exists to stop.
    if (!held) throw new AgentListBusyError('The agent list is busy. Try again in a moment.');
    try {
      this.writeFile(AGENTS_FILE, { agents: edit(this.read()) });
    } finally {
      rmSync(lock, { force: true });
    }
  }

  list(): McpAgent[] {
    const usage = this.readUsage();
    return this.read().map(({ hash: _hash, ...agent }) => ({ ...agent, lastUsedAt: usage[agent.id] ?? null }));
  }

  /** Makes an agent and its token. */
  create(name: string, profile: McpProfile = DEFAULT_PROFILE): { id: string; name: string; token: string } {
    const token = `agt_${randomBytes(32).toString('hex')}`;
    const agent: StoredAgent = { id: randomUUID(), name, createdAt: this.now().toISOString(), profile, hash: hashOf(token) };
    this.change((agents) => [...agents, agent]);
    return { id: agent.id, name, token };
  }

  /** Removes the agent: its token stops working at once. False when there is no such agent. */
  revoke(id: string): boolean {
    let removed = false;
    this.change((agents) => {
      const kept = agents.filter((agent) => agent.id !== id);
      removed = kept.length !== agents.length;
      return kept;
    });
    if (removed) {
      this.touched.delete(id);
      const { [id]: _gone, ...rest } = this.readUsage();
      this.writeFile(USAGE_FILE, rest);
    }
    return removed;
  }

  /**
   * The agent a presented token belongs to, or `undefined` for any other token. The moment of use goes to the separate
   * usage file (at most every 5 seconds per agent); the token list is never written here, so a call that overlaps a
   * revoke cannot put the revoked token back.
   */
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
    if (last === undefined || at.getTime() - last >= TOUCH_EVERY_MS) {
      this.touched.set(found.id, at.getTime());
      this.writeFile(USAGE_FILE, { ...this.readUsage(), [found.id]: at.toISOString() });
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
