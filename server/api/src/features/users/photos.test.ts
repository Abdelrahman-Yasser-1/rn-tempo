import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { signIn, startApi, type TestApi } from '../../../test/api.ts';

/** One black point, and one white point. */
const BLACK = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const WHITE = 'R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';

type Account = Awaited<ReturnType<typeof signIn>>;

let api: TestApi;
beforeEach(async () => {
  api = await startApi({ TRUST_PROXY: '1' });
});
afterEach(() => api.stop());

const set = (person: Pick<Account, 'accessToken'>, data: unknown) =>
  api.request
    .put('/api/v1/auth/me/photo')
    .set('Authorization', `Bearer ${person.accessToken}`)
    .send({ data });

const imageOf = async (person: Account) =>
  (
    (await api.request.get('/api/v1/auth/me').set('Authorization', `Bearer ${person.accessToken}`))
      .body as { image: string }
  ).image;

const open = (image: string) => api.request.get(new URL(image).pathname);

describe('the photo of a person', () => {
  it('is shown everywhere at the address the app used', async () => {
    const person = await signIn(api);
    const reply = await set(person, BLACK)
      .set('X-Forwarded-Proto', 'https')
      .set('X-Forwarded-Host', 'api.example.com');
    expect(reply.status).toBe(200);
    const { image } = reply.body as { image: string };
    expect(image).toMatch(/^https:\/\/api\.example\.com\/api\/v1\/photos\/[\da-f]{32}\.gif$/);

    const { pathname } = new URL(image);
    expect(new URL(await imageOf(person)).pathname).toBe(pathname);
    const login = await api.request.post('/api/v1/auth/login').send(person);
    expect(new URL((login.body as { image: string }).image).pathname).toBe(pathname);

    const picture = await open(image);
    expect(picture.type).toBe('image/gif');
    expect(picture.get('X-Content-Type-Options')).toBe('nosniff');
    expect((picture.body as Buffer).toString('base64')).toBe(BLACK);
  });

  it('gets a new address when it changes, and the old file is gone', async () => {
    const person = await signIn(api);
    const first = ((await set(person, BLACK)).body as { image: string }).image;
    const second = ((await set(person, WHITE)).body as { image: string }).image;
    expect(second).not.toBe(first);
    expect((await open(first)).status).toBe(404);
    expect((await open(second)).status).toBe(200);
    expect(api.pictures.size).toBe(1);
  });

  it('can be removed, also twice', async () => {
    const person = await signIn(api);
    await set(person, BLACK);
    expect((await set(person, null)).body).toMatchObject({ image: '' });
    expect((await set(person, null)).body).toMatchObject({ image: '' });
    expect(api.pictures.size).toBe(0);
  });

  it('goes with the account, and the photo of somebody else stays', async () => {
    const [person, other] = [await signIn(api), await signIn(api)];
    const image = ((await set(person, BLACK)).body as { image: string }).image;
    await set(other, WHITE);
    await api.request
      .post('/api/v1/auth/delete-account')
      .set('Authorization', `Bearer ${person.accessToken}`)
      .send({ password: person.password });
    expect((await open(image)).status).toBe(404);
    expect((await open(await imageOf(other))).status).toBe(200);
    expect(api.pictures.size).toBe(1);
  });

  it('keeps one photo when two arrive together', async () => {
    const person = await signIn(api);
    const replies = await Promise.all([set(person, BLACK), set(person, WHITE)]);
    expect(replies.map(({ status }) => status)).toEqual([200, 200]);
    expect(api.pictures.size).toBe(1);
    expect((await open(await imageOf(person))).status).toBe(200);
  });
});

describe('the profile and the photo', () => {
  const change = (person: Account, body: object) =>
    api.request
      .put(`/api/v1/users/${person.id}`)
      .set('Authorization', `Bearer ${person.accessToken}`)
      .send(body);

  it('keeps the photo when the name changes, also when the app sends the whole profile', async () => {
    const person = await signIn(api);
    const { image } = (await set(person, BLACK)).body as { image: string };
    const reply = await change(person, { firstName: 'Noor', image });
    expect(reply.body).toMatchObject({ firstName: 'Noor' });
    // Each request of the test has a port of its own.
    const shown = new URL((reply.body as { image: string }).image);
    expect(shown.pathname).toBe(new URL(image).pathname);
    expect((await open(image)).status).toBe(200);
  });

  it('removes the file when another address takes its place', async () => {
    const person = await signIn(api);
    await set(person, BLACK);
    const image = 'https://pictures.example.com/nour.png';
    expect((await change(person, { image })).body).toMatchObject({ image });
    expect(api.pictures.size).toBe(0);
  });

  it('cannot reach the photo of somebody else', async () => {
    const [person, other] = [await signIn(api), await signIn(api)];
    const theirs = ((await set(other, BLACK)).body as { image: string }).image;
    await change(person, { image: theirs.replace('http:', 'https:') });
    await set(person, null);
    expect((await open(theirs)).status).toBe(200);
  });
});

it('answers, and writes a line in the log, when the old file cannot be removed', async () => {
  const person = await signIn(api);
  const { image } = (await set(person, BLACK)).body as { image: string };
  api.media.remove = () => Promise.reject(new Error('The bucket answered 503 to a removal'));
  expect((await set(person, null)).status).toBe(200);
  expect((await open(image)).status).toBe(404);
  expect(api.log.join('')).toContain('is still there');
});

it('refuses an address without https that is not the own photo', async () => {
  const person = await signIn(api);
  const reply = await api.request
    .put(`/api/v1/users/${person.id}`)
    .set('Authorization', `Bearer ${person.accessToken}`)
    .send({ image: 'http://pictures.example.com/nour.png' });
  expect(reply.body).toMatchObject({ status: 400, errors: [{ path: 'image' }] });
});

describe('a photo that is refused', () => {
  it.each([
    ['a text', Buffer.from('hello').toString('base64')],
    ['a drawing that can hold scripts', Buffer.from('<svg/>').toString('base64')],
    ['nothing', ''],
  ])('%s, and the old photo stays', async (_name, data) => {
    const person = await signIn(api);
    const { image } = (await set(person, BLACK)).body as { image: string };
    const reply = await set(person, data);
    expect(reply.body).toMatchObject({ status: 400, errors: [{ path: 'data' }] });
    expect((await open(image)).status).toBe(200);
  });

  it('more than 5 MB, or no session', async () => {
    const person = await signIn(api);
    expect((await set(person, 'A'.repeat(7_500_000))).status).toBe(413);
    expect((await set({ accessToken: '' }, BLACK)).status).toBe(401);
  });

  it('unknown names answer 404', async () => {
    for (const name of ['..%2F.env', `${'0'.repeat(32)}.gif`]) {
      expect((await api.request.get(`/api/v1/photos/${name}`)).status).toBe(404);
    }
  });
});
