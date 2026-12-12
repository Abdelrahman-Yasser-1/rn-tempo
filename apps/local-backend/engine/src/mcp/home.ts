import { randomBytes } from 'node:crypto';
import { chmodSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { LEGACY } from '../brand.ts';

/** Where the MCP token and the records of running backends live: `~/.tempo-local-backend/mcp`. */
export const mcpHomeDir = (home: string = homedir()): string => join(home, LEGACY.homeDir, 'mcp');

const TOKEN = /^[0-9a-f]{64}$/;

function ownDir(dir: string): void {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (!lstatSync(dir).isDirectory()) throw new Error(`${dir} is not a folder.`);
}

/**
 * The per-install token every MCP client sends as `Authorization: Bearer <token>`. It is made once, kept in a file
 * only this user can read (0600), and shown in the app so an agent can be connected. Anyone who can read the file can
 * already change the backend folders, so it guards against other users and web pages, not against the owner.
 */
export function readOrCreateToken(dir: string): string {
  ownDir(dir);
  const file = join(dir, 'token');
  try {
    if (lstatSync(file).isFile()) {
      const text = readFileSync(file, 'utf8').trim();
      if (TOKEN.test(text)) return text;
    }
  } catch {
    // No token yet.
  }
  const token = randomBytes(32).toString('hex');
  rmSync(file, { force: true });
  writeFileSync(file, `${token}\n`, { mode: 0o600, flag: 'wx' });
  chmodSync(file, 0o600);
  return token;
}

/** One running backend that serves MCP, as the `mcp` command finds it. */
export interface RunningBackendRecord {
  name: string;
  /** The backend folder, absolute. */
  dir: string;
  /** The Streamable HTTP endpoint, on 127.0.0.1. */
  url: string;
  pid: number;
  startedAt: string;
}

const runningDir = (dir: string): string => join(dir, 'running');

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** Writes the record of a backend that serves MCP and returns what removes it again (when the backend stops). */
export function recordRunning(dir: string, record: RunningBackendRecord): () => void {
  ownDir(runningDir(dir));
  const port = new URL(record.url).port;
  const file = join(runningDir(dir), `${String(record.pid)}-${port}.json`);
  writeFileSync(file, `${JSON.stringify(record)}\n`, { mode: 0o600 });
  return () => rmSync(file, { force: true });
}

const isRecord = (value: unknown): value is RunningBackendRecord => {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.name === 'string' && typeof record.dir === 'string' && typeof record.url === 'string' && Number.isInteger(record.pid) && typeof record.startedAt === 'string';
};

/** The backends that serve MCP right now. Records of processes that are gone are removed on the way. */
export function listRunning(dir: string): RunningBackendRecord[] {
  let names: string[];
  try {
    names = readdirSync(runningDir(dir)).filter((name) => name.endsWith('.json'));
  } catch {
    return [];
  }
  const found: RunningBackendRecord[] = [];
  for (const name of names) {
    const file = join(runningDir(dir), name);
    try {
      const value: unknown = JSON.parse(readFileSync(file, 'utf8'));
      if (isRecord(value) && alive(value.pid)) found.push(value);
      else rmSync(file, { force: true });
    } catch {
      rmSync(file, { force: true });
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}
