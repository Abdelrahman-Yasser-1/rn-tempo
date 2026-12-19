import { mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { BRAND, LEGACY } from './brand.ts';
import { problemReply, type Reply } from './http.ts';

export const userDataHome = (): string => join(homedir(), LEGACY.homeDir);
export const UNTRUSTED_DETAIL = `Please trust the folder in ${BRAND.product.name} before running or writing its handlers.`;

export function untrustedFolder(): Reply {
  return problemReply(503, { title: 'Folder not trusted', detail: UNTRUSTED_DETAIL, extra: { type: 'https://mockyard.dev/problems/untrusted-folder' } });
}

/** Trust is machine-local, outside the backend, and follows the folder's real path. */
export class FolderTrust {
  readonly path: string;
  readonly required: boolean;
  private readonly home: string;
  constructor(path: string, required = false, home = userDataHome()) {
    this.required = required;
    this.home = home;
    this.path = realpathSync(path);
  }
  private folders(): string[] {
    try {
      const value = JSON.parse(readFileSync(join(this.home, 'trusted-folders.json'), 'utf8')) as { folders?: unknown };
      return Array.isArray(value.folders) ? value.folders.filter((item): item is string => typeof item === 'string') : [];
    } catch { return []; }
  }
  get trusted(): boolean { return this.folders().includes(this.path); }
  get allowed(): boolean { return !this.required || this.trusted; }
  set(trusted: boolean): void {
    const folders = new Set(this.folders());
    if (trusted) folders.add(this.path);
    else folders.delete(this.path);
    mkdirSync(this.home, { recursive: true, mode: 0o700 });
    const target = join(this.home, 'trusted-folders.json');
    const temp = `${target}.${randomUUID()}.tmp`;
    writeFileSync(temp, JSON.stringify({ folders: [...folders] }), { mode: 0o600 });
    renameSync(temp, target);
  }
}
