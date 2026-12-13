import { describe, expect, it } from 'vitest';

import type { RunnerEnvironment, RunnerResponse } from '../api/admin-api.gen';

import {
  fingerprint,
  formatSize,
  headersOf,
  isDirty,
  loadDrafts,
  newTab,
  paramsOf,
  pieces,
  prettyBody,
  reconcile,
  resolve,
  saveDrafts,
  statusTone,
  suggestedName,
  variablesOf,
  warningsFor,
  withParams,
  type Row,
} from './model';

const row = (key: string, value: string, over: Partial<Row> = {}): Row => ({
  id: key,
  enabled: true,
  key,
  value,
  description: '',
  ...over,
});
const local: RunnerEnvironment = {
  name: 'Local',
  builtIn: true,
  variables: [
    { name: 'baseUrl', value: 'https://127.0.0.1:8556' },
    { name: 'token', secret: true, hasValue: true },
    { name: 'empty', secret: true, hasValue: false },
  ],
};

describe('variables', () => {
  it('splits text into plain pieces and {{variables}}, allowing spaces inside the braces', () => {
    expect(pieces('{{ baseUrl }}/users/{{id}}')).toEqual([
      { text: '{{ baseUrl }}', variable: 'baseUrl' },
      { text: '/users/' },
      { text: '{{id}}', variable: 'id' },
    ]);
  });

  it('lists each variable once, from the URL, headers and body', () => {
    expect(
      variablesOf({
        method: 'POST',
        url: '{{baseUrl}}/a',
        headers: [{ name: 'Authorization', value: 'Bearer {{token}}' }],
        body: { kind: 'json', text: '{"a":"{{baseUrl}}"}' },
      }),
    ).toEqual(['baseUrl', 'token']);
  });

  it('resolves a value, a secret that has one, and a missing name', () => {
    expect(resolve(local, 'baseUrl')).toEqual({ kind: 'value', value: 'https://127.0.0.1:8556' });
    expect(resolve(local, 'token')).toEqual({ kind: 'secret' });
    expect(resolve(local, 'empty')).toEqual({ kind: 'missing' });
    expect(resolve(local, 'nope')).toEqual({ kind: 'missing' });
  });

  it('reads {{$dynamic}} variables as filled in by the engine, never from the environment', () => {
    expect(pieces('{{baseUrl}}/{{ $uuid }}')).toEqual([
      { text: '{{baseUrl}}', variable: 'baseUrl' },
      { text: '/' },
      { text: '{{ $uuid }}', variable: '$uuid' },
    ]);
    expect(resolve(local, '$uuid')).toEqual({
      kind: 'dynamic',
      description: 'a new UUID each send',
    });
    expect(resolve(local, '$timestamp')).toMatchObject({ kind: 'dynamic' });
    expect(pieces('Bearer {{$appUser:mona@example.com}}')).toEqual([
      { text: 'Bearer ' },
      { text: '{{$appUser:mona@example.com}}', variable: '$appUser:mona@example.com' },
    ]);
    expect(resolve(local, '$appUser:mona')).toEqual({
      kind: 'dynamic',
      description: 'a new token for the app user mona, each send',
    });
    const withDollar = { ...local, variables: [...local.variables, { name: '$nope', value: 'x' }] };
    expect(resolve(withDollar, '$nope')).toEqual({ kind: 'missing' });
    expect(resolve(local, '$constructor')).toEqual({ kind: 'missing' });
  });
});

describe('query parameters', () => {
  it('reads the pairs as written, without decoding', () => {
    expect(
      paramsOf('{{baseUrl}}/s?q=a%20b&page={{page}}&flag#top').map((item) => [
        item.key,
        item.value,
      ]),
    ).toEqual([
      ['q', 'a%20b'],
      ['page', '{{page}}'],
      ['flag', ''],
    ]);
  });

  it('rewrites the query from the rows that are on and named, keeping the fragment', () => {
    expect(
      withParams('/s?old=1#top', [
        row('q', 'x'),
        row('off', '1', { enabled: false }),
        row('', 'unnamed'),
        row('flag', ''),
      ]),
    ).toBe('/s?q=x&flag#top');
    expect(withParams('/s?old=1', [])).toBe('/s');
  });

  it('keeps stored rows while their live part matches, and rebuilds them when the URL changed', () => {
    const stored = [
      row('q', 'x', { id: 'keep', description: 'note' }),
      row('', '', { id: 'blank' }),
    ];
    expect(reconcile(stored, paramsOf('/s?q=x')).map((item) => item.id)).toEqual(['keep', 'blank']);
    const rebuilt = reconcile(stored, paramsOf('/s?q=y&page=2'));
    expect(rebuilt.map((item) => [item.key, item.value])).toEqual([
      ['q', 'y'],
      ['page', '2'],
      ['', ''],
    ]);
    expect(rebuilt[0]?.id).toBe('keep');
    expect(rebuilt[0]?.description).toBe('note');
  });

  it('turns header rows back into headers, leaving out rows that are off or unnamed', () => {
    expect(
      headersOf([row(' Accept ', 'json'), row('X-Off', '1', { enabled: false }), row('', 'x')]),
    ).toEqual([{ name: 'Accept', value: 'json' }]);
  });
});

describe('tabs', () => {
  it('counts a tab as unsaved until it is saved, then until it changes', () => {
    const tab = newTab();
    expect(isDirty(tab)).toBe(true);
    const saved = { ...tab, saved: fingerprint(tab.input) };
    expect(isDirty(saved)).toBe(false);
    expect(
      isDirty({ ...saved, input: { request: { ...tab.input.request, url: '{{baseUrl}}/other' } } }),
    ).toBe(true);
  });

  it('suggests a name from the method and the last part of the path', () => {
    expect(suggestedName({ method: 'GET', url: '{{baseUrl}}/users/42?x=1', headers: [] })).toBe(
      'GET 42',
    );
  });

  it('keeps tabs per backend and drops what it cannot read', () => {
    const store = new Map<string, string>();
    const port = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    };
    const tab = newTab();
    saveDrafts('/work/shop', { tabs: [tab], active: tab.id }, port);
    expect(loadDrafts('/work/shop', port)).toEqual({ tabs: [tab], active: tab.id });
    expect(loadDrafts('/work/other', port)).toEqual({ tabs: [], active: null });
    store.set('mockyard.requests.v1:/work/bad', '{"tabs":[{"id":1}],"active":"x"}');
    expect(loadDrafts('/work/bad', port)).toEqual({ tabs: [], active: null });
    store.set('mockyard.requests.v1:/work/broken', 'not json');
    expect(loadDrafts('/work/broken', port)).toEqual({ tabs: [], active: null });
  });
});

describe('responses', () => {
  const response = (over: Partial<RunnerResponse>): RunnerResponse => ({
    url: 'https://x',
    status: 200,
    statusText: 'OK',
    headers: [{ name: 'Content-Type', value: 'application/json; charset=utf-8' }],
    encoding: 'utf8',
    body: '{"a":1}',
    size: 7,
    truncated: false,
    timing: { totalMs: 3 },
    redirects: [],
    via: 'network',
    ...over,
  });

  it('indents JSON, leaves other text alone and has no text for bytes', () => {
    expect(prettyBody(response({}))).toBe('{\n  "a": 1\n}');
    expect(
      prettyBody(
        response({ headers: [{ name: 'content-type', value: 'text/plain' }], body: 'hi' }),
      ),
    ).toBe('hi');
    expect(prettyBody(response({ body: '{broken' }))).toBe('{broken');
    expect(prettyBody(response({ encoding: 'base64', body: 'AAEC' }))).toBeNull();
  });

  it('formats sizes and groups statuses', () => {
    expect([formatSize(512), formatSize(2048), formatSize(3 * 1024 * 1024)]).toEqual([
      '512 B',
      '2.0 KB',
      '3.0 MB',
    ]);
    expect([statusTone(204), statusTone(302), statusTone(404), statusTone(503)]).toEqual([
      'ok',
      'redirect',
      'bad',
      'bad',
    ]);
  });
});

describe('warnings', () => {
  it('warns about a body on GET and about variables with no value', () => {
    expect(
      warningsFor(
        {
          method: 'GET',
          url: '{{baseUrl}}/{{id}}',
          headers: [],
          body: { kind: 'text', text: 'x' },
        },
        local,
        'Local',
      ),
    ).toEqual([
      'A GET request usually has no body. Many servers ignore it.',
      '{{id}} has no value in Local. Send stops until it has one.',
    ]);
    expect(
      warningsFor(
        { method: 'POST', url: '{{baseUrl}}/a', headers: [], body: { kind: 'text', text: 'x' } },
        local,
        'Local',
      ),
    ).toEqual([]);
  });

  it('accepts known dynamic variables and stops on unknown ones', () => {
    expect(
      warningsFor(
        { method: 'GET', url: '{{baseUrl}}/{{$uuid}}?t={{$timestamp}}', headers: [] },
        local,
        'Local',
      ),
    ).toEqual([]);
    expect(
      warningsFor({ method: 'GET', url: '{{baseUrl}}/{{$nope}}', headers: [] }, local, 'Local'),
    ).toEqual(['{{$nope}} is not a dynamic variable. Send stops until it is fixed.']);
  });
});
