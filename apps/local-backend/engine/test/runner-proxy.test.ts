import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { connect, type AddressInfo, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  parseProxy,
  parseSendSettings,
  prepareSend,
  RunnerNetworkError,
  RunnerSendError,
  sendOverNetwork,
} from '../src/runner/send.ts';

const LOCAL = { allowPrivate: true, requireHttps: false };
const servers: Server[] = [];
const sockets = new Set<Socket>();
afterEach(async () => {
  for (const socket of sockets) socket.destroy();
  sockets.clear();
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.closeAllConnections();
          server.close(() => resolve());
        }),
    ),
  );
});

async function listen(server: Server): Promise<number> {
  servers.push(server);
  server.on('connection', (socket: Socket) => sockets.add(socket));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as AddressInfo).port;
}

/** A forward proxy: answers plain http requests itself, and opens CONNECT tunnels (or refuses them with `refuse`). */
async function proxy(
  refuse?: string,
): Promise<{
  port: number;
  seen: { url?: string; auth?: string; host?: string; connect?: string }[];
}> {
  const seen: { url?: string; auth?: string; host?: string; connect?: string }[] = [];
  const server = createServer((request, response) => {
    seen.push({
      url: request.url ?? '',
      auth: request.headers['proxy-authorization'] ?? '',
      host: request.headers.host ?? '',
    });
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ via: 'proxy', url: request.url }));
  });
  server.on(
    'connect',
    (request: { url?: string; headers: Record<string, string | undefined> }, client: Socket) => {
      seen.push({ connect: request.url ?? '', auth: request.headers['proxy-authorization'] ?? '' });
      if (refuse !== undefined) {
        client.end(`HTTP/1.1 ${refuse}\r\n\r\n`);
        return;
      }
      const [host = '', port = '443'] = (request.url ?? '').split(':');
      sockets.add(client);
      const upstream = connect(
        { host: host === 'localhost' ? '127.0.0.1' : host, port: Number(port) },
        () => {
          client.write('HTTP/1.1 200 Connection established\r\n\r\n');
          upstream.pipe(client);
          client.pipe(upstream);
        },
      );
      sockets.add(upstream);
      upstream.on('error', () => client.destroy());
      client.on('error', () => upstream.destroy());
    },
  );
  return { port: await listen(server), seen };
}

const hasOpenssl = spawnSync('openssl', ['version']).status === 0;

describe('the proxy setting', () => {
  it('reads an http proxy, with a user name and password as Proxy-Authorization', () => {
    expect(parseProxy('http://proxy.local:8080')).toEqual({
      url: new URL('http://proxy.local:8080'),
    });
    expect(parseProxy('http://ann:p%40ss@proxy.local:8080').authorization).toBe(
      `Basic ${Buffer.from('ann:p@ss').toString('base64')}`,
    );
    expect(() => parseProxy('https://proxy.local')).toThrow('http:// address');
    expect(() => parseProxy('socks5://proxy.local:1080')).toThrow('http:// address');
    expect(() => parseProxy('http://proxy.local:8080/path')).toThrow('nothing after them');
    expect(() => parseProxy('proxy.local')).toThrow('not an address');
  });

  it('takes the setting, and fills its {{variables}} like the request', () => {
    expect(parseSendSettings({ proxy: ' http://proxy.local:8080 ' })).toEqual({
      proxy: 'http://proxy.local:8080',
    });
    expect(parseSendSettings({ proxy: '' })).toEqual({});
    expect(() => parseSendSettings({ proxy: 8080 })).toThrow(RunnerSendError);
    const request = { method: 'GET', url: 'http://x.test', headers: [] };
    expect(
      prepareSend({
        request,
        settings: { proxy: 'http://ann:{{proxyPassword}}@proxy.local:8080' },
        variables: { proxyPassword: 's3' },
      }).settings.proxy,
    ).toBe('http://ann:s3@proxy.local:8080');
    expect(() =>
      prepareSend({
        request,
        settings: { proxy: 'http://ann:{{proxyPassword}}@proxy.local:8080' },
      }),
    ).toThrow('No value for {{proxyPassword}}.');
  });

  it('sends an http request through the proxy with the whole address', async () => {
    const { port, seen } = await proxy();
    const response = await sendOverNetwork(
      { method: 'GET', url: 'http://api.shop.invalid/orders?page=2', headers: [] },
      { proxy: `http://ann:pw@127.0.0.1:${String(port)}` },
      LOCAL,
    );
    expect(JSON.parse(response.body)).toEqual({
      via: 'proxy',
      url: 'http://api.shop.invalid/orders?page=2',
    });
    expect(seen).toEqual([
      {
        url: 'http://api.shop.invalid/orders?page=2',
        auth: `Basic ${Buffer.from('ann:pw').toString('base64')}`,
        host: 'api.shop.invalid',
      },
    ]);
  });

  it.skipIf(!hasOpenssl)('sends an https request through a CONNECT tunnel', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'runner-proxy-'));
    const made = spawnSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        join(dir, 'key.pem'),
        '-out',
        join(dir, 'cert.pem'),
        '-days',
        '1',
        '-subj',
        '/CN=localhost',
      ],
      { encoding: 'utf8' },
    );
    expect(made.status, made.stderr).toBe(0);
    const target = createHttpsServer(
      { key: readFileSync(join(dir, 'key.pem')), cert: readFileSync(join(dir, 'cert.pem')) },
      (request, response) => {
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify({ secure: true, path: request.url }));
      },
    );
    const targetPort = await listen(target);
    const { port, seen } = await proxy();
    const response = await sendOverNetwork(
      { method: 'GET', url: `https://localhost:${String(targetPort)}/hi`, headers: [] },
      { proxy: `http://127.0.0.1:${String(port)}`, insecureTls: true },
      LOCAL,
    );
    expect(JSON.parse(response.body)).toEqual({ secure: true, path: '/hi' });
    expect(seen).toEqual([{ connect: `localhost:${String(targetPort)}`, auth: '' }]);
    expect(response.timing.tlsMs).toBeGreaterThanOrEqual(0);
  });

  it('says why a tunnel or the proxy failed', async () => {
    const asks = await proxy('407 Proxy Authentication Required');
    await expect(
      sendOverNetwork(
        { method: 'GET', url: 'https://api.shop.invalid/', headers: [] },
        { proxy: `http://127.0.0.1:${String(asks.port)}` },
        LOCAL,
      ),
    ).rejects.toThrow('wants a user name and password (407)');
    const refuses = await proxy('403 Forbidden');
    await expect(
      sendOverNetwork(
        { method: 'GET', url: 'https://api.shop.invalid/', headers: [] },
        { proxy: `http://127.0.0.1:${String(refuses.port)}` },
        LOCAL,
      ),
    ).rejects.toThrow('did not open a tunnel to api.shop.invalid:443 (403 Forbidden)');
    const closed = createServer();
    const closedPort = await listen(closed);
    await new Promise<void>((resolve) => closed.close(() => resolve()));
    servers.splice(servers.indexOf(closed), 1);
    await expect(
      sendOverNetwork(
        { method: 'GET', url: 'http://api.shop.invalid/', headers: [] },
        { proxy: `http://127.0.0.1:${String(closedPort)}` },
        LOCAL,
      ),
    ).rejects.toThrow(RunnerNetworkError);
    await expect(
      sendOverNetwork(
        { method: 'GET', url: 'http://api.shop.invalid/', headers: [] },
        { proxy: `http://127.0.0.1:${String(closedPort)}` },
        LOCAL,
      ),
    ).rejects.toThrow('Could not reach the proxy');
  });

  it('is used only by an engine that may reach any address', async () => {
    await expect(
      sendOverNetwork(
        { method: 'GET', url: 'https://api.shop.test/', headers: [] },
        { proxy: 'http://127.0.0.1:9' },
        { allowPrivate: false, requireHttps: true },
      ),
    ).rejects.toThrow('only by the engine on your own machine');
  });
});
