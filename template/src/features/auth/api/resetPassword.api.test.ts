import { tokenStore } from '@services/secure-storage/tokenStore';
import { MOCK_CREDENTIALS, mockUser } from '@test-utils/seed';

import { forgotPassword, login, resetPassword, verifyOtp } from './auth.api';

const { email } = mockUser;
const code = '123456';
const password = 'second-pass-2';

beforeEach(async () => {
  await tokenStore.clear();
});

// The local backend must do what the server does, or a flow on a phone proves nothing.
describe('POST /auth/reset-password', () => {
  test('a wrong code changes nothing', async () => {
    await forgotPassword({ email });

    await expect(resetPassword({ email, code: '000000', password })).resolves.toEqual({
      success: false,
    });
    await expect(login(MOCK_CREDENTIALS)).resolves.toMatchObject({ username: mockUser.username });
  });

  test('the code of the mail sets the new password, once', async () => {
    await forgotPassword({ email });
    await expect(verifyOtp({ target: email, code, purpose: 'reset-password' })).resolves.toEqual({
      success: true,
    });

    await expect(resetPassword({ email, code, password })).resolves.toEqual({ success: true });

    await expect(login(MOCK_CREDENTIALS)).rejects.toMatchObject({ status: 401 });
    await expect(login({ ...MOCK_CREDENTIALS, password })).resolves.toMatchObject({
      username: mockUser.username,
    });
    await expect(resetPassword({ email, code, password: 'third-pass-3' })).resolves.toEqual({
      success: false,
    });
  });
});
