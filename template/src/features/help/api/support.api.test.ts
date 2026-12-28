import { ApiError } from '@services/http/errors';
import { request } from '@services/http/request';
import { tokenStore } from '@services/secure-storage/tokenStore';
import { MOCK_ACCESS_TOKEN, MOCK_REFRESH_TOKEN } from '@test-utils/seed';

import { ContactResponseSchema } from './schemas';
import { sendMessage } from './support.api';

// The local backend must answer like `server/api/src/contract/support.ts`, field by field.

const refusal = async (sending: Promise<unknown>): Promise<ApiError> => {
  const error: unknown = await sending.catch((thrown: unknown) => thrown);
  if (!(error instanceof ApiError)) {
    throw new TypeError('The message was not refused');
  }
  return error;
};

/** Test mode switches limits off; this header switches them on again for one request. */
const headers = { 'x-mockrain-test-faults': '1' };
const sendAnything = (data: unknown) =>
  request({ method: 'POST', url: '/support/messages', data, headers }, ContactResponseSchema);

describe('POST /support/messages', () => {
  test('is only for people who are signed in', async () => {
    await tokenStore.clear();

    expect((await refusal(sendMessage({ topic: 'bug', message: 'Hi' }))).status).toBe(401);
  });

  test('takes the message of a signed-in person', async () => {
    await tokenStore.setTokens({
      accessToken: MOCK_ACCESS_TOKEN,
      refreshToken: MOCK_REFRESH_TOKEN,
    });

    await expect(sendMessage({ topic: 'bug', message: 'Hi' })).resolves.toEqual({ success: true });
  });

  // One test, because the backend counts every try of the person, as the server does.
  test('checks the fields, and refuses the sixth try in an hour', async () => {
    await tokenStore.setTokens({
      accessToken: MOCK_ACCESS_TOKEN,
      refreshToken: MOCK_REFRESH_TOKEN,
    });

    await expect(sendAnything({ topic: 'bug', message: 'x'.repeat(2000) })).resolves.toEqual({
      success: true,
    });
    const wrong: readonly (readonly [unknown, readonly string[]])[] = [
      [{ topic: 'order', message: 'Hi' }, ['topic']],
      [{ topic: 'idea', message: '' }, ['message']],
      [{ topic: 'idea', message: 'x'.repeat(2001) }, ['message']],
      [{}, ['topic', 'message']],
    ];
    for (const [data, paths] of wrong) {
      const error = await refusal(sendAnything(data));
      expect(error.status).toBe(400);
      // The server says `topic`, the local backend `body.topic`. The app reads both.
      expect(error.details).toMatchObject({
        errors: paths.map((path) => ({ path: `body.${path}` })),
      });
    }

    const error = await refusal(sendAnything({ topic: 'bug', message: 'Hi' }));
    expect(error.status).toBe(429);
    expect(error.retryAfterSec).toBeGreaterThan(3500);
    expect(error.retryAfterSec).toBeLessThanOrEqual(3600);
  });
});
