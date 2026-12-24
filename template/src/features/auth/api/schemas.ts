import { z } from 'zod';

import { UserSchema } from '@features/auth/types';
import {
  arePasswordsEqual,
  emailSchema,
  nameSchema,
  PASSWORD_MISMATCH,
  passwordSchema,
} from '@shared/utils/schemas';

// Keys of the `validation` namespace, declared here so the i18n extractor keeps them.
// t('username.required', { ns: 'validation', defaultValue: 'Enter your username.' })
// t('username.taken', { ns: 'validation', defaultValue: 'This username is taken.' })
// t('email.taken', { ns: 'validation', defaultValue: 'There is already an account with this email.' })
// t('password.required', { ns: 'validation', defaultValue: 'Enter your password.' })

const usernameSchema = z.string().trim().min(1, 'username.required');

export const LoginRequestSchema = z.object({
  username: usernameSchema,
  password: z.string().min(1, 'password.required'),
});

export const LoginResponseSchema = UserSchema.extend({
  accessToken: z.string(),
  refreshToken: z.string(),
});

export const RegisterRequestSchema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    username: usernameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine(arePasswordsEqual, PASSWORD_MISMATCH);

/** A new password, typed twice. */
export const NewPasswordSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine(arePasswordsEqual, PASSWORD_MISMATCH);

/** The answer is the new user. The app only needs to know that there is one. */
export const RegisterResponseSchema = z.object({ id: z.number() });

export const ForgotPasswordRequestSchema = z.object({ email: emailSchema });

export const OtpPurposeSchema = z.enum(['register', 'reset-password']);
/** Route params of Otp; validated because `tempo-dev://otp` is a public deep link. */
export const OtpRouteParamsSchema = z.object({ target: emailSchema, purpose: OtpPurposeSchema });

export const OtpVerifyResponseSchema = z.object({ success: z.boolean() });

export const OtpResendResponseSchema = z.object({
  success: z.boolean(),
  retryAfterSec: z.number().int().nonnegative(),
});

export const SuccessResponseSchema = z.object({ success: z.boolean() });

export type LoginRequest = z.infer<typeof LoginRequestSchema>;
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;
export type NewPassword = z.infer<typeof NewPasswordSchema>;
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;
export type OtpPurpose = z.infer<typeof OtpPurposeSchema>;
export type OtpVerifyRequest = { target: string; code: string; purpose: OtpPurpose };
export type ResetPasswordRequest = { email: string; code: string; password: string };
