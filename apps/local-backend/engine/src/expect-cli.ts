import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { parseExpectations } from './expectations.ts';
import { DATA_DIR } from './folder.ts';
import { REQUEST_LOG_PATTERN } from './logs.ts';
import { DefinitionError } from './schema.ts';
import { checkExpectations, type CheckableRequest, type ExpectationReport, type RequestExpectation } from './shared/expectations.ts';

/** What the request files held: the entries (oldest first) and how many lines could not be read. */
export interface RequestFileRead {
  requests: CheckableRequest[];
  skipped: number;
}

const isEntry = (value: unknown): value is CheckableRequest => {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.id === 'number' && typeof entry.at === 'string' && typeof entry.method === 'string' && typeof entry.url === 'string' && typeof entry.req === 'object' && entry.req !== null;
};

/** Reads the `requests-YYYY-MM-DD.jsonl` files a served backend writes to `.data/logs`, oldest day first. */
export function readRequestFiles(dir: string): RequestFileRead {
  const logs = join(dir, DATA_DIR, 'logs');
  let names: string[];
  try {
    names = readdirSync(logs).filter((name) => REQUEST_LOG_PATTERN.test(name)).sort();
  } catch {
    return { requests: [], skipped: 0 };
  }
  const requests: CheckableRequest[] = [];
  let skipped = 0;
  for (const name of names) {
    const path = join(logs, name);
    // Only plain files: a link here could point anywhere.
    if (!lstatSync(path).isFile()) continue;
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      if (line.trim() === '') continue;
      try {
        const value: unknown = JSON.parse(line);
        if (isEntry(value)) requests.push(value);
        else skipped += 1;
      } catch {
        skipped += 1;
      }
    }
  }
  return { requests, skipped };
}

/** Reads an expectations file: a list, or `{ "expectations": [...] }`. `since` fills in each expectation that has none. */
export function readExpectationsFile(file: string, since?: string): RequestExpectation[] {
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(resolve(file), 'utf8'));
  } catch (error) {
    throw new DefinitionError(`Cannot read ${file} as JSON${error instanceof SyntaxError ? ` (${error.message})` : ''}.`);
  }
  const list = Array.isArray(value) ? value : typeof value === 'object' && value !== null ? (value as { expectations?: unknown }).expectations : undefined;
  const withSince = since === undefined || !Array.isArray(list) ? list : list.map((item: unknown) => (typeof item === 'object' && item !== null && !('since' in item) ? { ...item, since } : item));
  const parsed = parseExpectations(withSince);
  if (!parsed.ok) throw new DefinitionError(`Invalid expectations in ${file}: ${parsed.problems.join('; ')}`);
  return parsed.expectations;
}

/** `expect <dir> --file <file> [--since <iso>]` on the CLI: checks the expectations against the backend's request files. */
export function expectFromFiles(dir: string, file: string, since?: string): ExpectationReport & { checked: number; skipped: number } {
  if (since !== undefined && Number.isNaN(Date.parse(since))) throw new DefinitionError('--since needs a date and time, for example 2026-12-12T09:00:00Z.');
  const expectations = readExpectationsFile(file, since);
  const { requests, skipped } = readRequestFiles(dir);
  return { ...checkExpectations(requests, expectations), checked: requests.length, skipped };
}
