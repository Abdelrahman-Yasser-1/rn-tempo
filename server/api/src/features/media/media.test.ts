import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buffer } from 'node:stream/consumers';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { TestApi } from '../../../test/api.ts';
import { call, enter, startPortal } from '../../../test/portal.ts';
import { createMediaStore } from './store.ts';

/** One black point. */
const GIF = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');

/** The start of a photo of 4 by 3 points, with the way up that a phone writes into it. */
function photo(orientation: number): string {
  const exif = Buffer.from(
    `45786966000049492a0008000000010012010300010000000${orientation}00000000000000`,
    'hex',
  );
  const length = Buffer.alloc(2);
  length.writeUInt16BE(exif.length + 2);
  const frame = Buffer.from('ffc0000b080003000401011100ffd9', 'hex');
  return Buffer.concat([Buffer.from('ffd8ffe1', 'hex'), length, exif, frame]).toString('base64');
}

let api: TestApi;
let cookie: string;
beforeAll(async () => {
  api = await startPortal({ TRUST_PROXY: '1' });
  cookie = (await enter(api, 'editor')).cookie;
});
afterAll(() => api.stop());

const upload = (data: string, as = cookie) => call(api, 'post', '/media', as).send({ data });

it('shows an uploaded picture in the app, at the address the app used', async () => {
  const { name } = (await upload(GIF)).body as { name: string };
  const added = await call(api, 'post', '/content', cookie).send({
    type: 'announcement',
    slug: 'picture',
    values: { en: { title: 'Look', image: { media: name, alt: 'A point' } } },
  });
  const { id } = added.body as { id: number };
  await call(api, 'post', `/content/${id}/publish`, cookie).send({ version: 1 });

  const shown = await api.request
    .get('/api/v1/content/announcement/picture')
    .set('X-Forwarded-Proto', 'https')
    .set('X-Forwarded-Host', 'api.example.com');
  const url = `https://api.example.com/api/v1/media/${name}`;
  expect(shown.body).toMatchObject({
    fields: { image: { url, alt: 'A point', width: 1, height: 1 } },
  });

  const picture = await api.request.get(new URL(url).pathname);
  expect(picture.type).toBe('image/gif');
  expect(picture.get('Cache-Control')).toContain('immutable');
  expect(picture.get('X-Content-Type-Options')).toBe('nosniff');
  expect((picture.body as Buffer).toString('base64')).toBe(GIF);
});

it.each([
  ['a drawing that can hold scripts', SVG.toString('base64')],
  ['a text', Buffer.from('hello').toString('base64')],
  ['half a picture', GIF.slice(0, 8)],
])('refuses %s', async (_name, data) => {
  const reply = await upload(data);
  expect(reply.body).toMatchObject({ status: 400, errors: [{ path: 'data' }] });
});

it.each([
  [1, { width: 4, height: 3 }],
  [3, { width: 4, height: 3 }],
  [6, { width: 3, height: 4 }],
])('gives the size that people see for a photo with orientation %s', async (orientation, size) => {
  expect((await upload(photo(orientation))).body).toMatchObject({ type: 'image/jpeg', ...size });
});

it('takes 5 MB from an editor, and does not read them from a stranger', async () => {
  const bytes = Buffer.concat([Buffer.from(GIF, 'base64'), Buffer.alloc(5 * 1024 * 1024 - 42)]);
  expect((await upload(bytes.toString('base64'))).status).toBe(201);
  expect((await upload('A'.repeat(7_500_000))).status).toBe(413);
  expect((await upload('A'.repeat(200_000), '')).status).toBe(401);
});

it.each(['..%2F.env', 'x.gif', `${'0'.repeat(32)}.svg`, `${'0'.repeat(32)}.gif`])(
  'answers %s with 404',
  async (name) => {
    expect((await api.request.get(`/api/v1/media/${name}`)).status).toBe(404);
  },
);

describe('where the bytes are', () => {
  const bytes = new Uint8Array(Buffer.from(GIF, 'base64'));

  it('keeps them in a folder', async () => {
    const folder = await mkdtemp(path.join(tmpdir(), 'media-'));
    const store = createMediaStore({ MEDIA_URL: `file:${folder}/new` });
    await store.put('a.gif', bytes, 'image/gif');
    expect(new Uint8Array((await store.get('a.gif')) ?? [])).toEqual(bytes);
    expect(await store.get('b.gif')).toBeUndefined();
    await store.remove('a.gif');
    await store.remove('a.gif');
    expect(await store.get('a.gif')).toBeUndefined();
    await rm(folder, { recursive: true });
  });

  it('keeps them in a bucket, and signs each request', async () => {
    const objects = new Map<string, Buffer>();
    const server = createServer((request, response) => {
      void (async () => {
        const { url = '', method, headers } = request;
        if (!/^AWS4-HMAC-SHA256 Credential=key\//.test(headers.authorization ?? '')) {
          response.writeHead(403).end();
        } else if (method === 'PUT') {
          objects.set(url, await buffer(request));
          response.end();
        } else if (method === 'DELETE') {
          response.writeHead(objects.delete(url) ? 204 : 404).end();
        } else {
          response.writeHead(objects.has(url) ? 200 : 404).end(objects.get(url));
        }
      })();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const MEDIA_URL = `s3://pictures?region=eu-central-1&endpoint=${endpoint}`;
    const store = createMediaStore({ MEDIA_URL, MEDIA_KEY_ID: 'key', MEDIA_SECRET: 'secret' });
    await store.put('a.gif', bytes, 'image/gif');
    expect([...objects.keys()]).toEqual(['/pictures/a.gif']);
    expect(await store.get('a.gif')).toEqual(bytes);
    expect(await store.get('b.gif')).toBeUndefined();
    await store.remove('a.gif');
    await store.remove('a.gif');
    expect(objects.size).toBe(0);

    const wrong = createMediaStore({ MEDIA_URL, MEDIA_KEY_ID: 'other', MEDIA_SECRET: 'secret' });
    await expect(wrong.put('c.gif', bytes, 'image/gif')).rejects.toThrow('403');
    await expect(wrong.remove('c.gif')).rejects.toThrow('403');
    server.close();
  });
});
