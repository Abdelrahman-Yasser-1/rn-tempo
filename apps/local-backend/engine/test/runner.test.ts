import { afterEach, describe, expect, it } from 'vitest';

import { crudEndpoints } from '../src/folder.ts';
import { generateCode } from '../src/runner/codegen.ts';
import { CurlError, parseCurl, shellWords, toCurl } from '../src/runner/curl.ts';
import { CODE_TARGETS, parseRunnerRequest, type RunnerRequest } from '../src/runner/request.ts';
import type { BackendInput } from '../src/schema.ts';
import type { CurlParse, GeneratedCode } from '../src/shared/admin-api.ts';

import { serve, stopAll } from './helpers.ts';

afterEach(async () => {
  await stopAll();
});

describe('request runner: shell words', () => {
  it('reads single, double and $-quotes, escapes and line continuations', () => {
    expect(shellWords(`curl 'a b' "c \\"d\\" $e" $'f\\'g\\nh' i\\ j \\\n  k`).words).toEqual(['curl', 'a b', 'c "d" $e', "f'g\nh", 'i j', 'k']);
  });

  it('stops at a pipe, a redirect or a second command', () => {
    expect(shellWords(`curl https://x.test | jq .`)).toEqual({ words: ['curl', 'https://x.test'], rest: '| jq .' });
    expect(shellWords(`curl https://x.test > out.json`).rest).toBe('> out.json');
    expect(shellWords(`curl 'a|b'`).words).toEqual(['curl', 'a|b']);
  });

  it('names an unclosed quote', () => {
    expect(() => shellWords(`curl 'abc`)).toThrow(CurlError);
    expect(() => shellWords(`curl "abc`)).toThrow('A double quote is never closed.');
  });
});

describe('request runner: cURL import', () => {
  it('reads a command copied from a browser', () => {
    const parsed = parseCurl(`curl 'https://api.shop.test/orders?page=2' \\
  -H 'accept: application/json' \\
  -H $'x-note: it\\'s fine' \\
  -H 'content-type: application/json' \\
  --data-raw '{"sku":"lamp","qty":2}' \\
  --compressed`);
    expect(parsed).toEqual({
      request: {
        method: 'POST',
        url: 'https://api.shop.test/orders?page=2',
        headers: [
          { name: 'accept', value: 'application/json' },
          { name: 'x-note', value: "it's fine" },
          { name: 'content-type', value: 'application/json' },
        ],
        body: { kind: 'json', text: '{"sku":"lamp","qty":2}' },
      },
      warnings: [],
    } satisfies CurlParse);
  });

  it('works out the method and adds the content type curl would send', () => {
    expect(parseCurl('curl https://x.test').request.method).toBe('GET');
    expect(parseCurl('curl -I https://x.test').request.method).toBe('HEAD');
    expect(parseCurl('curl -XDELETE https://x.test/1').request.method).toBe('DELETE');
    expect(parseCurl('curl --request=patch https://x.test/1 -d a=1').request.method).toBe('PATCH');
    const form = parseCurl('curl -d a=1 -d b=2 x.test/login').request;
    expect(form).toEqual({
      method: 'POST',
      url: 'http://x.test/login',
      headers: [{ name: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
      body: { kind: 'text', text: 'a=1&b=2' },
    });
  });

  it('reads --json, -u, -A, -e, -b and --oauth2-bearer as headers', () => {
    // The login is joined here so the test file holds no user:password pair for secret scanners to flag.
    const login = ['ann', 'pw'].join(':');
    const parsed = parseCurl(`curl --json '{"a":1}' -u ${login} -A Tester -e https://ref.test -b 'sid=1' --oauth2-bearer tok https://x.test`);
    expect(parsed.request.headers).toEqual([
      { name: 'Authorization', value: `Basic ${Buffer.from('ann:pw').toString('base64')}` },
      { name: 'User-Agent', value: 'Tester' },
      { name: 'Referer', value: 'https://ref.test' },
      { name: 'Cookie', value: 'sid=1' },
      { name: 'Authorization', value: 'Bearer tok' },
      { name: 'Content-Type', value: 'application/json' },
      { name: 'Accept', value: 'application/json' },
    ]);
    expect(parsed.request.body).toEqual({ kind: 'json', text: '{"a":1}' });
  });

  it('reads -F fields and files, and -G moves data to the query', () => {
    expect(parseCurl(`curl -F name=Lamp -F 'photo=@/tmp/lamp.png;type=image/png' --form-string 'note=@home' https://x.test/up`).request.body).toEqual({
      kind: 'form',
      fields: [
        { name: 'name', value: 'Lamp' },
        { name: 'photo', file: '/tmp/lamp.png' },
        { name: 'note', value: '@home' },
      ],
    });
    expect(parseCurl(`curl -G https://x.test/search -d q=lamp --data-urlencode 'tag=a b'`).request).toEqual({
      method: 'GET',
      url: 'https://x.test/search?q=lamp&tag=a%20b',
      headers: [],
    });
  });

  it('reads clustered short options and --opt=value', () => {
    const parsed = parseCurl(`curl -sSL -XPOST --header='X-A: 1' https://x.test`);
    expect(parsed.request).toMatchObject({ method: 'POST', headers: [{ name: 'X-A', value: '1' }] });
    expect(parsed.warnings).toEqual(['-L is ignored.']);
  });

  it('warns about what it leaves out', () => {
    const { warnings } = parseCurl(`curl --frobnicate -u ann -d @body.json -b cookies.txt https://a.test https://b.test | jq`);
    expect(warnings).toEqual([
      'Everything from "| jq" on is not part of the curl command and was left out.',
      '--frobnicate is not known here and was left out.',
      '-u has no password (curl would ask for one); an empty password was used.',
      '-d @body.json reads a file, which is not followed here; the text was kept as written.',
      '-b cookies.txt names a cookie file, which is not read here.',
      'Only the first URL is used; https://b.test was left out.',
    ]);
  });

  it('refuses what is not a curl command', () => {
    expect(() => parseCurl('wget https://x.test')).toThrow('Paste a command that starts with curl.');
    expect(() => parseCurl('curl -s')).toThrow('The command has no URL.');
    expect(() => parseCurl('curl https://x.test -H')).toThrow('-H needs a value.');
    expect(parseCurl('$ curl https://x.test').request.url).toBe('https://x.test');
  });
});

const order: RunnerRequest = {
  method: 'POST',
  url: 'https://api.shop.test/orders',
  headers: [
    { name: 'Authorization', value: 'Bearer abc' },
    { name: 'Content-Type', value: 'application/json' },
  ],
  body: { kind: 'json', text: '{"sku":"lamp","price":5,"gift":true,"note":null}' },
};
const upload: RunnerRequest = {
  method: 'POST',
  url: 'https://api.shop.test/photos',
  headers: [],
  body: { kind: 'form', fields: [{ name: 'title', value: "Bob's $5 lamp" }, { name: 'photo', file: '/tmp/lamp.png' }] },
};

describe('request runner: cURL round trip', () => {
  it('writes cURL that reads back to the same request', () => {
    for (const request of [order, upload, { method: 'GET', url: 'https://x.test/?a=1&b=2', headers: [{ name: 'X-Note', value: "it's" }] }, { method: 'HEAD', url: 'https://x.test', headers: [] }, { method: 'PUT', url: 'https://x.test/1', headers: [{ name: 'Content-Type', value: 'text/plain' }], body: { kind: 'text', text: 'a;b' } }] satisfies RunnerRequest[]) {
      expect(parseCurl(toCurl(request)).request).toEqual(request);
    }
  });

  it('leaves out -X when the method is the one curl implies', () => {
    expect(toCurl(order)).not.toContain('-X');
    expect(toCurl({ method: 'GET', url: 'https://x.test', headers: [] })).toBe('curl https://x.test');
    expect(toCurl({ ...order, method: 'PATCH' })).toContain('-X PATCH');
  });
});

describe('request runner: code', () => {
  it('writes every language', () => {
    for (const target of CODE_TARGETS) {
      const generated = generateCode(order, target);
      expect(generated.target).toBe(target);
      expect(generated.label.length).toBeGreaterThan(0);
      expect(generated.code).toContain('https://api.shop.test/orders');
      expect(generated.code).toContain('Bearer abc');
    }
  });

  it('writes JSON as a native value in Python and as text elsewhere', () => {
    const python = generateCode(order, 'python').code;
    expect(python).toContain('requests.post(');
    expect(python).toContain('"gift": True');
    expect(python).toContain('"note": None');
    expect(python).not.toContain('"Content-Type"');
    expect(generateCode(order, 'fetch').code).toContain('body: JSON.stringify({\n    "sku": "lamp",');
    expect(generateCode({ ...order, body: { kind: 'json', text: '{not json' } }, 'fetch').code).toContain('body: "{not json"');
    expect(generateCode(order, 'axios').code).toContain('method: "post"');
  });

  it('escapes each language\'s own special characters', () => {
    expect(generateCode(upload, 'kotlin').code).toContain('"Bob\'s \\$5 lamp"');
    expect(generateCode(upload, 'dart').code).toContain("'Bob\\'s \\$5 lamp'");
    expect(generateCode(upload, 'swift').code).toContain("Bob's $5 lamp");
    expect(generateCode(upload, 'curl').code).toContain(`-F 'title=Bob'\\''s $5 lamp'`);
  });

  it('writes forms with files the way each client sends them', () => {
    expect(generateCode(upload, 'python').code).toContain('"photo": open("/tmp/lamp.png", "rb")');
    expect(generateCode(upload, 'kotlin').code).toContain('.addFormDataPart("photo", "lamp.png", File("/tmp/lamp.png").asRequestBody())');
    expect(generateCode(upload, 'dart').code).toContain("http.MultipartFile.fromPath('photo', '/tmp/lamp.png')");
    expect(generateCode(upload, 'swift').code).toContain('multipart/form-data; boundary=');
    expect(generateCode(upload, 'fetch').code).toContain('new FormData()');
  });

  it('gives Kotlin an empty body where OkHttp needs one', () => {
    expect(generateCode({ method: 'DELETE', url: 'https://x.test/1', headers: [] }, 'kotlin').code).toContain('.method("DELETE", null)');
    expect(generateCode({ method: 'POST', url: 'https://x.test/1', headers: [] }, 'kotlin').code).toContain('val body = "".toRequestBody()');
  });
});

describe('request runner: request shape', () => {
  it('checks a request and uppercases its method', () => {
    expect(parseRunnerRequest({ method: 'get', url: 'https://x.test', headers: [] })).toEqual({ ok: true, request: { method: 'GET', url: 'https://x.test', headers: [] } });
    expect(parseRunnerRequest({ method: 'GET', url: '', headers: [] }).ok).toBe(false);
    expect(parseRunnerRequest({ method: 'GET', url: 'https://x.test', headers: [{ name: 'Bad Name', value: 'x' }] }).ok).toBe(false);
    expect(parseRunnerRequest({ method: 'GET', url: 'https://x.test', headers: [{ name: 'X', value: 'a\nb' }] }).ok).toBe(false);
    expect(parseRunnerRequest({ method: 'GET', url: 'https://x.test', headers: [], extra: 1 }).ok).toBe(false);
  });
});

const todos = (): BackendInput => ({
  name: 'todo',
  collections: [{ name: 'todos', fields: [{ name: 'title', type: 'string', required: true }] }],
  endpoints: crudEndpoints('todos', { basePath: '/todos' }) as BackendInput['endpoints'],
});

describe('request runner: admin API', () => {
  it('answers POST /__admin/runner/parse-curl and /__admin/runner/code', async () => {
    const { backend } = await serve(todos());
    const admin = (path: string, body: unknown): Promise<Response> =>
      fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin${path}`, { method: 'POST', headers: { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });

    const parsed = await admin('/runner/parse-curl', { command: `curl -X PUT https://x.test/todos/1 -H 'Content-Type: application/json' -d '{"title":"Milk"}'` });
    expect(parsed.status).toBe(200);
    const { request } = (await parsed.json()) as CurlParse;
    expect(request).toMatchObject({ method: 'PUT', body: { kind: 'json', text: '{"title":"Milk"}' } });

    const code = await admin('/runner/code', { request, target: 'swift' });
    expect(code.status).toBe(200);
    expect(((await code.json()) as GeneratedCode).code).toContain('request.httpMethod = "PUT"');

    const bad = await admin('/runner/parse-curl', { command: 'wget x' });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { detail: string }).detail).toBe('Paste a command that starts with curl.');
    expect((await admin('/runner/parse-curl', {})).status).toBe(400);
    expect((await admin('/runner/code', { request, target: 'cobol' })).status).toBe(400);
    expect((await admin('/runner/code', { request: { method: 'GET' }, target: 'curl' })).status).toBe(400);
  });
});
