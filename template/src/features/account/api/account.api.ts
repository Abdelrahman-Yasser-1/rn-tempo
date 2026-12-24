import { request } from '@services/http/request';

import { ChangePasswordResponseSchema, DeleteAccountResponseSchema } from './schemas';
import type { ChangePassword, DeleteAccount } from './schemas';

/** Ends every session of the person and opens a new one for this device. */
export function changePassword({ currentPassword, password }: Readonly<ChangePassword>) {
  return request(
    { method: 'POST', url: '/auth/change-password', data: { currentPassword, password } },
    ChangePasswordResponseSchema,
  );
}

export function deleteAccount({ password }: Readonly<DeleteAccount>) {
  return request(
    { method: 'POST', url: '/auth/delete-account', data: { password } },
    DeleteAccountResponseSchema,
  );
}
