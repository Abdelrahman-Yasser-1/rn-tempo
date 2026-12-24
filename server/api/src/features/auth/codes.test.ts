import { afterAll, beforeAll, expect, it } from 'vitest';

import { register, startApi, type TestApi } from '../../../test/api.ts';

let api: TestApi;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.stop());

const post = (path: string, body: object, language = 'en') =>
  api.request.post(`/api/v1/auth/${path}`).set('Accept-Language', language).send(body);

function lastCode(email: string): string {
  const mail = api.mails.findLast(({ to }) => to === email);
  return /\d{6}/.exec(mail?.text ?? '')?.[0] ?? 'no code';
}

const verify = async (target: string, code: string, purpose = 'register') =>
  (await post('otp/verify', { target, code, purpose })).body as unknown;

const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

it('sends a code on registration, and the code confirms the address', async () => {
  const { email, id } = await register(api);
  const read = () => api.db.orm.public.User.first({ id });
  expect((await read())?.emailVerifiedAt).toBeNull();
  const code = lastCode(email);
  expect(await verify(email, wrong(code))).toEqual({ success: false });
  expect(await verify(email.toUpperCase(), code)).toEqual({ success: true });
  expect((await read())?.emailVerifiedAt).toBeInstanceOf(Date);
  // A code works once.
  expect(await verify(email, code)).toEqual({ success: false });
});

it('spends a code on the fifth wrong try', async () => {
  const { email } = await register(api);
  const code = lastCode(email);
  for (let count = 0; count < 5; count += 1) {
    expect(await verify(email, wrong(code))).toEqual({ success: false });
  }
  expect(await verify(email, code)).toEqual({ success: false });
});

it('does not allow more than five tries by sending them at once', async () => {
  const { email } = await register(api);
  const code = lastCode(email);
  const guesses = Array.from({ length: 6 }, () => verify(email, wrong(code)));
  await Promise.all(guesses);
  const row = await api.db.orm.public.OneTimeCode.first({ target: email });
  expect(row?.attempts).toBeLessThanOrEqual(5);
});

it('refuses a code after ten minutes, and one for another purpose', async () => {
  const { email } = await register(api);
  const code = lastCode(email);
  expect(await verify(email, code, 'reset-password')).toEqual({ success: false });
  api.wait(601);
  expect(await verify(email, code)).toEqual({ success: false });
});

it('answers the same for an unknown address, and sends it nothing', async () => {
  const { email } = await register(api);
  api.mails.length = 0;
  const known = await post('forgot-password', { email });
  const unknown = await post('forgot-password', { email: 'stranger@example.com' });
  expect(known.body).toEqual({ success: true });
  expect(unknown.body).toEqual(known.body);
  expect(api.mails.map(({ to }) => to)).toEqual([email]);

  api.wait(20);
  const body = { purpose: 'reset-password' };
  const knownAgain = await post('otp/resend', { ...body, target: email });
  const unknownAgain = await post('otp/resend', { ...body, target: 'stranger@example.com' });
  expect(knownAgain.body).toEqual({ success: true, retryAfterSec: 40 });
  expect(unknownAgain.body).toEqual(knownAgain.body);
  expect(api.mails).toHaveLength(1);
});

it('sends a new code after a minute, and the old one stops working', async () => {
  const { email } = await register(api);
  const old = lastCode(email);
  api.wait(60);
  const reply = await post('otp/resend', { target: email, purpose: 'register' });
  expect(reply.body).toEqual({ success: true, retryAfterSec: 60 });
  const fresh = lastCode(email);
  if (fresh !== old) {
    expect(await verify(email, old)).toEqual({ success: false });
  }
  expect(await verify(email, fresh)).toEqual({ success: true });
});

it('writes the mail in the language of the app, or in English', async () => {
  const { email } = await register(api);
  await post('forgot-password', { email }, 'ar');
  expect(api.mails.at(-1)?.subject).toMatch(/[\u0600-\u06FF]/);
  api.wait(60);
  await post('forgot-password', { email }, 'xx');
  expect(api.mails.at(-1)?.subject).toBe('Your code to reset the password');
});

it('AC-B-8: keeps codes and addresses out of the log', async () => {
  api.log.length = 0;
  const { email, password } = await register(api);
  await verify(email, lastCode(email));
  const log = api.log.join('');
  expect(log).toContain('/api/v1/auth/otp/verify');
  for (const secret of [email, password, lastCode(email)]) {
    expect(log).not.toContain(secret);
  }
});

it('accepts a code once when it arrives eight times at once', async () => {
  const own = await startApi();
  const { email } = await register(own);
  const accepted: number[] = [];
  // More than one round: in the first, the database connections open one after the other, so the
  // tries hardly meet.
  for (let round = 0; round < 3; round += 1) {
    const code = /\d{6}/.exec(own.mails.at(-1)?.text ?? '')?.[0];
    const body = { target: email, code, purpose: 'register' };
    const replies = await Promise.all(
      Array.from({ length: 8 }, () => own.request.post('/api/v1/auth/otp/verify').send(body)),
    );
    accepted.push(replies.filter((reply) => (reply.body as { success: boolean }).success).length);
    own.wait(60);
    await own.request
      .post('/api/v1/auth/otp/resend')
      .send({ target: email, purpose: 'register' })
      .expect(200);
  }
  await own.stop();
  expect(accepted).toEqual([1, 1, 1]);
});
