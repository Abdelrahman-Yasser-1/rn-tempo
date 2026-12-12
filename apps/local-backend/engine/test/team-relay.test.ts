import { request as httpRequest } from 'node:http';

import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';

import { TeamRelayProvider, relayServerProblem, type TeamRelaySettings } from '../src/share/team-relay.ts';
import type { ProviderStatus, ShareProvider, ShareTunnel } from '../src/share/provider.ts';
import type { RequestEntry, ShareStatus } from '../src/shared/admin-api.ts';
import { MAX_RELAYS_PER_ACCOUNT, TEAM_TOKEN_HEADER } from '../src/team-relay.ts';

import { serve, stopAll } from './helpers.ts';
import { member, rawCall, startSite, stopTeams, type Site } from './team-helpers.ts';

afterEach(async () => {
  await stopAll();
  await stopTeams();
});

/** The real team relay, remembering the local address it was asked to carry, so a test can call it directly. */
class Recording implements ShareProvider {
  readonly name = 'team-relay';
  origin = '';
  private readonly inner: TeamRelayProvider;

  constructor(settings: TeamRelaySettings) {
    this.inner = new TeamRelayProvider(settings);
  }

  status(): Promise<ProviderStatus> {
    return this.inner.status();
  }

  start(origin: string): Promise<ShareTunnel> {
    this.origin = origin;
    return this.inner.start(origin);
  }
}

const definition = {
  name: 'relayed',
  endpoints: [
    { id: 'ping', type: 'static' as const, method: 'GET' as const, path: '/ping', body: { pong: true } },
    { id: 'echo', type: 'static' as const, method: 'POST' as const, path: '/echo', status: 201, body: { ok: true } },
  ],
};

async function makeToken(site: Site, name = 'laptop'): Promise<string> {
  const made = await site.owner.hub('POST', '/me/tokens', { name });
  expect(made.status).toBe(201);
  return String(made.json().token);
}

async function sharedBackend(site: Site): Promise<{ admin: (method: string, body?: unknown) => Promise<Response>; logs: () => Promise<RequestEntry[]>; made: Recording[]; server: string }> {
  const made: Recording[] = [];
  const { backend } = await serve(definition, {
    shareRelay: (settings) => {
      const provider = new Recording(settings);
      made.push(provider);
      return provider;
    },
  });
  const base = `http://127.0.0.1:${String(backend.admin.port)}/__admin`;
  const headers = { authorization: `Bearer ${backend.admin.token}`, 'content-type': 'application/json' };
  const admin = (method: string, body?: unknown): Promise<Response> => fetch(`${base}/share`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const logs = async (): Promise<RequestEntry[]> => (await (await fetch(`${base}/requests`, { headers })).json()) as RequestEntry[];
  const server = `http://127.0.0.1:${String(site.team.port)}`;
  return { admin, logs, made, server };
}

async function openLink(admin: (method: string, body?: unknown) => Promise<Response>, server: string, token: string): Promise<ShareStatus> {
  const answer = await admin('POST', { visibility: 'team', team: { server, token } });
  expect(answer.status).toBe(201);
  return (await answer.json()) as ShareStatus;
}

/** The link's path on the team server, for example `/r/<id>`. */
const pathOf = (status: ShareStatus): string => new URL(String(status.share?.link)).pathname.replace(/\/$/, '');

describe('team tokens', () => {
  it('are made, listed and revoked under your own profile; the token is shown once', async () => {
    const site = await startSite({ backend: false });
    const token = await makeToken(site);
    expect(token).toMatch(/^tlt_[A-Za-z0-9_-]{43}$/);
    const listed = await site.owner.hub('GET', '/me/tokens');
    expect(listed.status).toBe(200);
    expect(listed.body).not.toContain(token);
    const tokens = (JSON.parse(listed.body) as unknown) as { id: string; name: string; revokedAt: string | null }[];
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.name).toBe('laptop');
    expect((await site.owner.hub('POST', '/me/tokens', {})).status).toBe(400);
    expect((await site.owner.hub('DELETE', '/me/tokens/nope')).status).toBe(404);
    expect((await site.owner.hub('DELETE', `/me/tokens/${String(tokens[0]?.id)}`)).status).toBe(200);
    const after = JSON.parse((await site.owner.hub('GET', '/me/tokens')).body) as { revokedAt: string | null }[];
    expect(after[0]?.revokedAt).not.toBeNull();
  });

  it('any team account can make its own; nobody sees another account\'s tokens', async () => {
    const site = await startSite();
    const viewer = await member(site, 'vic@example.com', 'viewer');
    await makeToken(site, 'owner box');
    const made = await viewer.hub('POST', '/me/tokens', { name: 'vic box' });
    expect(made.status).toBe(201);
    const mine = JSON.parse((await viewer.hub('GET', '/me/tokens')).body) as { name: string }[];
    expect(mine.map((row) => row.name)).toEqual(['vic box']);
  });

  it('are not a way into the hub or the admin API', async () => {
    const site = await startSite();
    const token = await makeToken(site);
    const hub = await rawCall(site.team.port, { path: '/__hub/me', headers: { authorization: `Bearer ${token}` } });
    expect(hub.status).toBe(401);
    const admin = await rawCall(site.team.port, { path: '/__admin/b/demo/endpoints', headers: { authorization: `Bearer ${token}` } });
    expect(admin.status).toBeGreaterThanOrEqual(400);
  });
});

describe('team links through the relay', () => {
  it('serves the backend to a team token; the engine logs the request as shared', async () => {
    const site = await startSite({ backend: false });
    const token = await makeToken(site);
    const { admin, logs, server } = await sharedBackend(site);
    const status = await openLink(admin, server, token);
    expect(status.share?.provider).toBe('team-relay');
    expect(status.share?.relay).toBe(server);
    expect(status.share?.key).toBeNull();
    expect(JSON.stringify(status)).not.toContain(token);
    const path = pathOf(status);
    expect(path).toMatch(/^\/r\/[A-Za-z0-9_-]{22}$/);

    const ping = await rawCall(site.team.port, { path: `${path}/ping`, headers: { [TEAM_TOKEN_HEADER]: token } });
    expect(ping.status).toBe(200);
    expect(ping.json()).toEqual({ pong: true });
    expect(String(ping.headers['content-security-policy'])).toContain('sandbox');

    const echo = await rawCall(site.team.port, { method: 'POST', path: `${path}/echo`, headers: { [TEAM_TOKEN_HEADER]: token, 'content-type': 'application/json' }, body: '{"a":1}' });
    expect(echo.status).toBe(201);

    const entries = await logs();
    const shared = entries.filter((entry) => entry.source === 'shared');
    expect(shared.map((entry) => entry.url)).toEqual(expect.arrayContaining(['/ping', '/echo']));
    expect(JSON.stringify(entries)).not.toContain(token);
  });

  it('a member of no backend can open it too (any team account)', async () => {
    const site = await startSite();
    const viewer = await member(site, 'vic@example.com', 'viewer');
    const theirs = String((await viewer.hub('POST', '/me/tokens', { name: 'vic' })).json().token);
    const token = await makeToken(site);
    const { admin, server } = await sharedBackend(site);
    const path = pathOf(await openLink(admin, server, token));
    expect((await rawCall(site.team.port, { path: `${path}/ping`, headers: { [TEAM_TOKEN_HEADER]: theirs } })).status).toBe(200);
  });

  it('refuses a visitor without a token, with a wrong or revoked one, or from a disabled account', async () => {
    const site = await startSite();
    const viewer = await member(site, 'vic@example.com', 'viewer');
    const made = (await viewer.hub('POST', '/me/tokens', { name: 'vic' })).json();
    const theirs = String(made.token);
    const token = await makeToken(site);
    const { admin, server } = await sharedBackend(site);
    const path = pathOf(await openLink(admin, server, token));
    const call = (headers: Record<string, string>): Promise<number> => rawCall(site.team.port, { path: `${path}/ping`, headers }).then((answer) => answer.status);

    expect(await call({})).toBe(401);
    expect(await call({ [TEAM_TOKEN_HEADER]: `tlt_${'x'.repeat(43)}` })).toBe(401);
    expect(await call({ [TEAM_TOKEN_HEADER]: theirs })).toBe(200);

    const accounts = JSON.parse((await site.owner.hub('GET', '/team/accounts')).body) as { id: string; email: string }[];
    const vic = accounts.find((row) => row.email === 'vic@example.com');
    expect((await site.owner.hub('POST', `/team/accounts/${String(vic?.id)}/disable`)).status).toBe(200);
    expect(await call({ [TEAM_TOKEN_HEADER]: theirs })).toBe(401);
    expect((await site.owner.hub('POST', `/team/accounts/${String(vic?.id)}/enable`)).status).toBe(200);
    expect(await call({ [TEAM_TOKEN_HEADER]: theirs })).toBe(200);

    // Disabling ended Vic's dashboard sessions, so Vic signs in again to revoke the token.
    expect((await viewer.login('vic@example.com')).status).toBe(200);
    const record = made.record as { id: string };
    expect((await viewer.hub('DELETE', `/me/tokens/${record.id}`)).status).toBe(200);
    expect(await call({ [TEAM_TOKEN_HEADER]: theirs })).toBe(401);
  });

  it('a signed-in dashboard browser can open it when there is no separate public host', async () => {
    const site = await startSite({ backend: false });
    const token = await makeToken(site);
    const { admin, server } = await sharedBackend(site);
    const path = pathOf(await openLink(admin, server, token));
    const ping = await site.owner.call('GET', `${path}/ping`);
    expect(ping.status).toBe(200);
    // A change carried by the cookie must come from the dashboard's own origin.
    const forged = await rawCall(site.team.port, { method: 'POST', path: `${path}/echo`, headers: { cookie: site.owner.cookie, origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' });
    expect(forged.status).toBe(403);
  });

  it('keeps the engine\'s own admin API and WebSockets out of reach', async () => {
    const site = await startSite({ backend: false });
    const token = await makeToken(site);
    const { admin, server } = await sharedBackend(site);
    const path = pathOf(await openLink(admin, server, token));
    expect((await rawCall(site.team.port, { path: `${path}/__admin/share`, headers: { [TEAM_TOKEN_HEADER]: token } })).status).toBe(404);
    const refused = await new Promise<number>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${String(site.team.port)}${path}/ping`, { headers: { [TEAM_TOKEN_HEADER]: token } });
      ws.on('unexpected-response', (_req, res) => {
        resolve(res.statusCode ?? 0);
        ws.terminate();
      });
      ws.on('open', () => {
        resolve(101);
        ws.close();
      });
      ws.on('error', () => undefined);
    });
    expect(refused).toBe(403);
  });

  it('refuses a request sent straight to the share listener, even with a made-up proof', async () => {
    const site = await startSite({ backend: false });
    const token = await makeToken(site);
    const { admin, made, server } = await sharedBackend(site);
    await openLink(admin, server, token);
    const origin = new URL(String(made[0]?.origin));
    const status = await new Promise<number>((resolve, reject) => {
      const req = httpRequest({ host: origin.hostname, port: origin.port, path: '/ping', headers: { 'x-tempo-relay-proof': 'guess' } }, (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      });
      req.once('error', reject);
      req.end();
    });
    expect(status).toBe(401);
  });

  it('a link needs a team server address that keeps the token safe, and a well-formed token', async () => {
    expect(relayServerProblem('http://team.example.com')).toMatch(/https/);
    expect(relayServerProblem('https://user:pw@team.example.com')).toMatch(/user name/);
    expect(relayServerProblem('https://team.example.com')).toBeUndefined();
    expect(relayServerProblem('http://127.0.0.1:4100')).toBeUndefined();

    const site = await startSite({ backend: false });
    const token = await makeToken(site);
    const { admin, server } = await sharedBackend(site);
    expect((await admin('POST', { visibility: 'team', team: { server: 'http://team.example.com', token } })).status).toBe(400);
    expect((await admin('POST', { visibility: 'team', team: { server, token: 'nope' } })).status).toBe(400);
    expect((await admin('POST', { visibility: 'team', team: { server, token: `tlt_${'y'.repeat(43)}` } })).status).toBe(502);
    expect((await admin('POST', { visibility: 'public', team: { server, token } })).status).toBe(400);
  });

  it('ends on the team server when the link is revoked, and ends the link when the team server stops', async () => {
    const site = await startSite({ backend: false });
    const token = await makeToken(site);
    const { admin, server } = await sharedBackend(site);
    const path = pathOf(await openLink(admin, server, token));
    expect((await admin('DELETE')).status).toBe(200);
    await expect.poll(async () => (await rawCall(site.team.port, { path: `${path}/ping`, headers: { [TEAM_TOKEN_HEADER]: token } })).status).toBe(404);

    await openLink(admin, server, token);
    site.team.relays.closeAll();
    await expect.poll(async () => ((await (await admin('GET')).json()) as ShareStatus).lastEnded?.reason).toBe('tunnel-closed');
  });

  it(`allows ${String(MAX_RELAYS_PER_ACCOUNT)} open links per account`, async () => {
    const site = await startSite({ backend: false });
    const token = await makeToken(site);
    const server = `http://127.0.0.1:${String(site.team.port)}`;
    for (let index = 0; index < MAX_RELAYS_PER_ACCOUNT; index += 1) {
      const { admin } = await sharedBackend(site);
      await openLink(admin, server, token);
    }
    const { admin } = await sharedBackend(site);
    const extra = await admin('POST', { visibility: 'team', team: { server, token } });
    expect(extra.status).toBe(502);
    expect(JSON.stringify(await extra.json())).toMatch(/as many/);
  });
});
