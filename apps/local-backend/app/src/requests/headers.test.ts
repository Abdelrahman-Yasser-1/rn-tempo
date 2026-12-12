import { describe, expect, it } from 'vitest';

import type { RunnerRequest } from '../api/admin-api.gen';

import { automaticHeaders, headerReport, HEADER_PRESETS, sortedRows, withPreset } from './headers';
import type { Row } from './model';

const row = (key: string, value = 'v', enabled = true): Row => ({
  id: key + value,
  enabled,
  key,
  value,
  description: '',
});

describe('headers', () => {
  it('counts what is sent and names duplicates, bad names and rows with no name', () => {
    const report = headerReport([
      row('Accept'),
      row('X-Debug', '1'),
      row('x-debug', '2'),
      row('X-Legacy', 'true', false),
      row('Bad Name'),
      row('', 'orphan'),
    ]);
    expect(report).toEqual({ sent: 4, unnamed: 1, invalid: ['Bad Name'], duplicates: ['X-Debug'] });
  });

  it('lists the headers the engine adds for each body mode', () => {
    const base: RunnerRequest = { method: 'POST', url: 'http://x', headers: [] };
    expect(automaticHeaders(base)).toEqual(['Host: from the URL', 'Connection: close']);
    expect(automaticHeaders({ ...base, body: { kind: 'json', text: '{}' } })).toContain(
      'Content-Type: application/json',
    );
    expect(
      automaticHeaders({
        ...base,
        headers: [{ name: 'Content-Type', value: 'application/vnd.api+json' }],
        body: { kind: 'json', text: '{}' },
      }),
    ).not.toContain('Content-Type: application/json');
    expect(automaticHeaders({ ...base, body: { kind: 'form', fields: [] } })).toContain(
      'Content-Type: multipart/form-data with its boundary',
    );
  });

  it('adds a preset without changing headers already set', () => {
    const json = HEADER_PRESETS.find((preset) => preset.id === 'json');
    if (json === undefined) throw new Error('no JSON preset');
    expect(withPreset([{ name: 'accept', value: 'text/csv' }], json)).toEqual([
      { name: 'accept', value: 'text/csv' },
      { name: 'Content-Type', value: 'application/json' },
    ]);
  });

  it('sorts rows by name, any case, with unnamed rows last', () => {
    expect(sortedRows([row('b'), row(''), row('A'), row('c')]).map((item) => item.key)).toEqual([
      'A',
      'b',
      'c',
      '',
    ]);
  });
});
