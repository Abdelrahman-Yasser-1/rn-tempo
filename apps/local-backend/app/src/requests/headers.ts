import type { RunnerHeader, RunnerRequest } from '../api/admin-api.gen';

import { HEADER_NAME, withHeader } from './auth';
import { contentTypeHeader, modeOf } from './body';
import type { Row } from './model';

/** What the Headers part counts and warns about (R5). Only rows that are switched on are sent, so only they count. */
export type HeaderReport = Readonly<{
  sent: number;
  /** Rows with a value but no name. */
  unnamed: number;
  /** Names the engine would refuse. */
  invalid: readonly string[];
  /** Names that are sent more than once, as first written. */
  duplicates: readonly string[];
}>;

export function headerReport(rows: readonly Row[]): HeaderReport {
  const on = rows.filter((row) => row.enabled);
  const named = on.filter((row) => row.key.trim() !== '');
  const seen = new Map<string, { name: string; count: number }>();
  for (const row of named) {
    const name = row.key.trim();
    const entry = seen.get(name.toLowerCase());
    seen.set(name.toLowerCase(), { name: entry?.name ?? name, count: (entry?.count ?? 0) + 1 });
  }
  return {
    sent: named.length,
    unnamed: on.filter((row) => row.key.trim() === '' && row.value !== '').length,
    invalid: named.map((row) => row.key.trim()).filter((name) => !HEADER_NAME.test(name)),
    duplicates: [...seen.values()].filter((entry) => entry.count > 1).map((entry) => entry.name),
  };
}

/** The headers the engine adds itself, and the Content-Type the body mode brings, so the table never has to hold them. */
export function automaticHeaders(request: RunnerRequest): string[] {
  const out = ['Host: from the URL'];
  const mode = modeOf(request);
  if (mode !== 'none') out.push('Content-Length: the size of the body');
  if (mode === 'json' && contentTypeHeader(request) === '')
    out.push('Content-Type: application/json');
  if (mode === 'multipart') out.push('Content-Type: multipart/form-data with its boundary');
  if (mode === 'graphql')
    out.push(
      request.method === 'GET'
        ? 'GraphQL: sent in the query string'
        : 'Content-Type: application/json',
    );
  out.push('Connection: close');
  return out;
}

export const HEADER_PRESETS = [
  {
    id: 'json',
    name: 'JSON API',
    headers: [
      { name: 'Accept', value: 'application/json' },
      { name: 'Content-Type', value: 'application/json' },
    ],
  },
  {
    id: 'xml',
    name: 'XML API',
    headers: [
      { name: 'Accept', value: 'application/xml' },
      { name: 'Content-Type', value: 'application/xml' },
    ],
  },
  {
    id: 'fresh',
    name: 'No cache',
    headers: [
      { name: 'Cache-Control', value: 'no-cache' },
      { name: 'Pragma', value: 'no-cache' },
    ],
  },
] as const satisfies readonly { id: string; name: string; headers: readonly RunnerHeader[] }[];
export type HeaderPreset = (typeof HEADER_PRESETS)[number];

/** The headers with a preset's headers added where the name is not there yet. Headers already set keep their value. */
export function withPreset(headers: readonly RunnerHeader[], preset: HeaderPreset): RunnerHeader[] {
  return preset.headers.reduce<RunnerHeader[]>(
    (out, header) =>
      out.some((item) => item.name.toLowerCase() === header.name.toLowerCase())
        ? out
        : withHeader(out, header.name, header.value),
    [...headers],
  );
}

/** Rows sorted by name (A to Z, any case), unnamed rows last. The sort is stable, so repeated names keep their order. */
export function sortedRows(rows: readonly Row[]): Row[] {
  return [...rows].sort((a, b) => {
    const left = a.key.trim();
    const right = b.key.trim();
    if (left === '' || right === '') return left === right ? 0 : left === '' ? 1 : -1;
    return left.localeCompare(right, 'en', { sensitivity: 'base' });
  });
}
