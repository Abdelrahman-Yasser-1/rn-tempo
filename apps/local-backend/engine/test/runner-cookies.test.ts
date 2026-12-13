import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { COOKIES_FILE, CookieJar, cookieJarIn, domainMatch, parseSetCookie, pathMatch } from '../src/runner/cookies.ts';
import { parseSendSettings, sendOverNetwork } from '../src/runner/send.ts';
import type { RunnerRequest } from '../src/shared/admin-api.ts';

const NOW = Date.parse('2026-12-13T10:00:00.000Z');
const url = (text: string) => new URL(text);

describe('cookie jar: reading Set-Cookie', () => {
  it('reads the name, value and attributes, with defaults from the URL', () => {
    expect(parseSetCookie('sid=abc123; Path=/; HttpOnly; Secure; SameSite=strict; Max-Age=60', url('https://shop.test/login'), NOW)).toEqual({
      name: 'sid',
      value: 'abc123',
      domain: 'shop.test',
      hostOnly: true,
      path: '/',
      expires: '2026-12-13T10:01:00.000Z',
      secure: true,
      httpOnly: true,
      sameSite: 'Strict',
    });
    expect(parseSetCookie('theme=dark', url('http://shop.test/a/b/page'), NOW)).toMatchObject({ path: '/a/b', hostOnly: true, secure: false, httpOnly: false });
    expect(parseSetCookie('t=1; Domain=.shop.test; Expires=Wed, 01 Jan 2031 00:00:00 GMT', url('http://api.shop.test/'), NOW)).toMatchObject({ domain: 'shop.test', hostOnly: false, expires: '2031-01-01T00:00:00.000Z' });
  });

  it('ignores a cookie the URL may not set', () => {
    expect(parseSetCookie('t=1; Domain=other.test', url('http://shop.test/'), NOW)).toBeUndefined();
    expect(parseSetCookie('t=1; Domain=test', url('http://shop.test/'), NOW)).toBeUndefined();
    expect(parseSetCookie('t=1; Secure', url('http://shop.test/'), NOW)).toBeUndefined();
    expect(parseSetCookie('t=1; Secure', url('http://localhost:8443/'), NOW)).toMatchObject({ secure: true });
    expect(parseSetCookie('novalue', url('http://shop.test/'), NOW)).toBeUndefined();
    expect(parseSetCookie('=x', url('http://shop.test/'), NOW)).toBeUndefined();
  });

  it('matches domains and paths as RFC 6265 does', () => {
    expect(domainMatch('api.shop.test', 'shop.test')).toBe(true);
    expect(domainMatch('myshop.test', 'shop.test')).toBe(false);
    expect(domainMatch('10.0.0.1', '0.0.1')).toBe(false);
    expect(pathMatch('/api/users', '/api')).toBe(true);
    expect(pathMatch('/apix', '/api')).toBe(false);
    expect(pathMatch('/api/', '/api/')).toBe(true);
  });
});

describe('cookie jar: keeping and sending', () => {
  it('sends matching cookies, longer paths first, and replaces or removes them as servers ask', () => {
    let now = NOW;
    const jar = new CookieJar(undefined, () => now);
    expect(jar.store(['sid=1; Path=/', 'deep=2; Path=/api', 'wide=3; Domain=shop.test; Path=/'], url('https://shop.test/login'))).toBe(3);
    expect(jar.header(url('https://shop.test/api/users'))).toBe('deep=2; sid=1; wide=3');
    expect(jar.header(url('https://api.shop.test/'))).toBe('wide=3');
    expect(jar.header(url('https://other.test/'))).toBeUndefined();
    jar.store(['sid=9; Path=/'], url('https://shop.test/'));
    expect(jar.header(url('https://shop.test/'))).toBe('sid=9; wide=3');
    jar.store(['sid=; Path=/; Max-Age=0'], url('https://shop.test/'));
    expect(jar.header(url('https://shop.test/'))).toBe('wide=3');
    jar.store(['short=1; Max-Age=5'], url('https://shop.test/'));
    now += 6000;
    expect(jar.list().map((cookie) => cookie.name)).toEqual(['wide', 'deep']);
  });

  it('keeps a secure cookie off plain http, and removes cookies by domain, path and name', () => {
    const jar = new CookieJar(undefined, () => NOW);
    jar.store(['s=1; Secure', 'p=2'], url('https://shop.test/'));
    expect(jar.header(url('http://shop.test/'))).toBe('p=2');
    expect(jar.remove({ domain: 'shop.test', path: '/', name: 's' })).toBe(1);
    expect(jar.remove()).toBe(1);
    expect(jar.list()).toEqual([]);
  });

  it('keeps the jar in .data, private to the user, and reads it back', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cookies-'));
    try {
      const jar = cookieJarIn(dir);
      jar.store(['sid=abc; Max-Age=3600'], url('https://shop.test/'));
      const file = join(dir, COOKIES_FILE);
      expect(statSync(file).mode & 0o777).toBe(0o600);
      expect(readFileSync(file, 'utf8')).toContain('"sid"');
      expect(cookieJarIn(dir).header(url('https://shop.test/'))).toBe('sid=abc');
      cookieJarIn(dir).remove();
      expect(cookieJarIn(dir).list()).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('cookie jar: sending', () => {
  let server: Server;
  let port = 0;
  const seen: (string | undefined)[] = [];
  beforeAll(async () => {
    server = createServer((request: IncomingMessage, response: ServerResponse) => {
      seen.push(request.headers.cookie);
      if (request.url === '/login') {
        response.writeHead(302, { location: '/home', 'set-cookie': ['sid=s1; Path=/; HttpOnly', 'theme=dark; Path=/'] });
        response.end();
        return;
      }
      response.writeHead(200, { 'content-type': 'text/plain' });
      response.end('ok');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const policy = { allowPrivate: true, requireHttps: false, resolve: () => Promise.resolve(['127.0.0.1']) };
  const get = (path: string, headers: RunnerRequest['headers'] = []): RunnerRequest => ({ method: 'GET', url: `http://shop.test:${String(port)}${path}`, headers });

  it('keeps the cookies a login sets, sends them on the redirect and the next send, and adds to a Cookie header', async () => {
    seen.length = 0;
    const jar = new CookieJar();
    await sendOverNetwork(get('/login'), {}, policy, jar);
    expect(seen).toEqual([undefined, 'sid=s1; theme=dark']);
    await sendOverNetwork(get('/me', [{ name: 'Cookie', value: 'theme=light; extra=1' }]), {}, policy, jar);
    expect(seen[2]).toBe('theme=light; extra=1; sid=s1');
  });

  it('neither sends nor keeps cookies when the setting is off', async () => {
    seen.length = 0;
    const jar = new CookieJar();
    jar.store(['old=1'], url(`http://shop.test:${String(port)}/`));
    await sendOverNetwork(get('/login'), { cookies: false }, policy, jar);
    expect(seen).toEqual([undefined, undefined]);
    expect(jar.list().map((cookie) => cookie.name)).toEqual(['old']);
    expect(parseSendSettings({ cookies: false })).toEqual({ cookies: false });
    expect(() => parseSendSettings({ cookies: 'no' })).toThrow('settings.cookies is true or false.');
  });
});
