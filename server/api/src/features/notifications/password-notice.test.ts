import { afterEach, beforeEach, expect, it } from 'vitest';

import { lastCode, signIn, startApi, type TestApi } from '../../../test/api.ts';
import { LOCALES } from '../../contract/content.ts';

let api: TestApi;
beforeEach(async () => {
  api = await startApi();
});
afterEach(() => api.stop());

type Item = { title: string; body: string; topic: string; link: string | null; read: boolean };

const post = (path: string, body: object, token = '') =>
  api.request.post(`/api/v1/auth/${path}`).set('Authorization', `Bearer ${token}`).send(body);

async function list(token: string, language = 'en') {
  const reply = await api.request
    .get('/api/v1/notifications')
    .set('Authorization', `Bearer ${token}`)
    .set('Accept-Language', language);
  return (reply.body as { notifications: Item[] }).notifications;
}

it('AC-Q-1: tells a person that their password was changed, and nobody else', async () => {
  const [me, other] = [await signIn(api), await signIn(api)];
  const reply = await post(
    'change-password',
    { currentPassword: me.password, password: 'new-horse-22' },
    me.accessToken,
  );
  const { accessToken } = reply.body as { accessToken: string };
  expect(await list(accessToken)).toEqual([
    expect.objectContaining({
      title: 'Your password was changed',
      topic: 'account',
      link: 'settings/change-password',
      read: false,
    }),
  ]);
  expect(await list(other.accessToken)).toEqual([]);
  const titles = new Set<string>();
  for (const language of LOCALES) {
    titles.add((await list(accessToken, language))[0]?.title ?? '');
  }
  expect(titles.size).toBe(LOCALES.length);
});

it('tells them after a reset, and not after a wrong code', async () => {
  const { email, username } = await signIn(api);
  await post('forgot-password', { email });
  const code = lastCode(api, email);
  const password = 'new-horse-22';
  await post('reset-password', {
    email,
    password,
    code: code === '000000' ? '111111' : '000000',
  });
  expect(await api.db.orm.public.Notification.first()).toBeNull();
  await post('reset-password', { email, password, code });
  const { accessToken } = (await post('login', { username, password })).body as {
    accessToken: string;
  };
  expect((await list(accessToken)).map(({ title }) => title)).toEqual([
    'Your password was changed',
  ]);
});

it('says nothing when the current password is wrong', async () => {
  const { accessToken } = await signIn(api);
  await post(
    'change-password',
    { currentPassword: 'wrong-horse-9', password: 'new-horse-22' },
    accessToken,
  );
  expect(await list(accessToken)).toEqual([]);
});
