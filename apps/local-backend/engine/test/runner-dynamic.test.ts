import { describe, expect, it } from 'vitest';

import { resolveVariables } from '../src/runner/send.ts';
import type { RunnerRequest } from '../src/runner/request.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('request runner: dynamic variables', () => {
  it('fills them in fresh for each send, one value per name in a send', () => {
    const request: RunnerRequest = {
      method: 'POST',
      url: 'https://x.test/orders/{{$uuid}}?at={{$timestamp}}&n={{$randomInt}}',
      headers: [{ name: 'X-Id', value: '{{ $uuid }}' }, { name: 'X-At', value: '{{$isoTimestamp}}' }],
      body: { kind: 'json', text: '{"id":"{{$guid}}","other":"{{$randomUUID}}"}' },
    };
    const now = new Date('2026-12-13T10:00:00.000Z');
    const first = resolveVariables(request, {}, now);
    expect(first.missing).toEqual([]);
    const url = new URL(first.request.url);
    const id = url.pathname.split('/').pop() ?? '';
    expect(id).toMatch(UUID);
    expect(first.request.headers).toEqual([{ name: 'X-Id', value: id }, { name: 'X-At', value: '2026-12-13T10:00:00.000Z' }]);
    expect(url.searchParams.get('at')).toBe(String(Math.floor(now.getTime() / 1000)));
    const n = Number(url.searchParams.get('n'));
    expect(Number.isInteger(n) && n >= 0 && n <= 1000).toBe(true);
    const body = first.request.body;
    const parsed = body?.kind === 'json' ? (JSON.parse(body.text) as { id: string; other: string }) : { id: '', other: '' };
    expect(parsed.id).toMatch(UUID);
    expect(parsed.id).not.toBe(id);
    expect(parsed.other).not.toBe(parsed.id);
    expect(new URL(resolveVariables(request, {}, now).request.url).pathname).not.toBe(url.pathname);
  });

  it('lists an unknown one as missing and never takes it from the variables', () => {
    const request: RunnerRequest = { method: 'GET', url: 'https://x.test/{{$nope}}/{{$constructor}}', headers: [] };
    const result = resolveVariables(request, { $nope: 'x' });
    expect(result.missing).toEqual(['$nope', '$constructor']);
    expect(result.request.url).toBe('https://x.test/{{$nope}}/{{$constructor}}');
  });

  it('leaves plain variables as they were', () => {
    const request: RunnerRequest = { method: 'GET', url: '{{baseUrl}}/a/{{id}}', headers: [] };
    expect(resolveVariables(request, { baseUrl: 'https://x.test', id: '7' }).request.url).toBe('https://x.test/a/7');
  });
});
