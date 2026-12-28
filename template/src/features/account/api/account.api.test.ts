import { request } from '@services/http/request';
import { tokenStore } from '@services/secure-storage/tokenStore';
import { MOCK_ACCESS_TOKEN, MOCK_CREDENTIALS, MOCK_REFRESH_TOKEN } from '@test-utils/seed';

import { deleteAccount } from './account.api';
import { ChangePasswordResponseSchema } from './schemas';

const login = () =>
  request(
    { method: 'POST', url: '/auth/login', data: MOCK_CREDENTIALS },
    ChangePasswordResponseSchema,
  );

// The local backend must do what the server does, or a flow on a phone proves nothing.
describe('POST /auth/delete-account', () => {
  beforeEach(async () => {
    await tokenStore.setTokens({
      accessToken: MOCK_ACCESS_TOKEN,
      refreshToken: MOCK_REFRESH_TOKEN,
    });
  });

  test('a wrong password deletes nothing', async () => {
    await expect(deleteAccount({ password: 'not-the-pass-1' })).rejects.toMatchObject({
      code: 'VALIDATION',
    });
    await expect(login()).resolves.toHaveProperty('accessToken');
  });

  test('the account is gone, and nobody can sign in to it again', async () => {
    await expect(deleteAccount({ password: MOCK_CREDENTIALS.password })).resolves.toEqual({
      success: true,
    });

    await tokenStore.clear();
    await expect(login()).rejects.toMatchObject({ status: 401 });
  });
});
