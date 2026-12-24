import { z } from 'zod';

import { arePasswordsEqual, PASSWORD_MISMATCH, passwordSchema } from '@shared/utils/schemas';

// t('password.required', { ns: 'validation', defaultValue: 'Enter your password.' })
// t('password.wrong', { ns: 'validation', defaultValue: 'Incorrect password.' })
const ownPasswordSchema = z.string().min(1, 'password.required');

export const ChangePasswordSchema = z
  .object({
    currentPassword: ownPasswordSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine(arePasswordsEqual, PASSWORD_MISMATCH);

export const DeleteAccountSchema = z.object({ password: ownPasswordSchema });

/** The tokens of a new session. The local backend sends the user along, which is dropped here. */
export const ChangePasswordResponseSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
});

export const DeleteAccountResponseSchema = z.object({ success: z.literal(true) });

export type ChangePassword = z.infer<typeof ChangePasswordSchema>;
export type DeleteAccount = z.infer<typeof DeleteAccountSchema>;
