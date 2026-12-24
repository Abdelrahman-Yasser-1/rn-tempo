import { z } from 'zod';

import { defineEndpoint } from '../shared/endpoint.ts';
import { emailInput, usernameInput, UserSchema } from './users.ts';

const tokens = { accessToken: z.string(), refreshToken: z.string() };
const purpose = z.enum(['register', 'reset-password']);
export type CodePurpose = z.infer<typeof purpose>;

const TOO_MANY = { 429: 'Too many requests' };

export const login = defineEndpoint({
  id: 'auth.login',
  method: 'post',
  path: '/auth/login',
  summary: 'Sign in',
  tag: 'auth',
  access: 'public',
  body: z.object({
    username: usernameInput,
    password: z.string().min(1).max(200),
    expiresInMins: z
      .number()
      .positive()
      .optional()
      .meta({ description: 'Shortens the access token. It cannot make it last longer.' }),
  }),
  status: 200,
  response: UserSchema.extend(tokens).meta({ id: 'SignedInUser' }),
  problems: { 401: 'The username or password is wrong', ...TOO_MANY },
});

export const refresh = defineEndpoint({
  id: 'auth.refresh',
  method: 'post',
  path: '/auth/refresh',
  summary: 'Trade a refresh token for new tokens',
  tag: 'auth',
  access: 'public',
  body: z.object({ refreshToken: z.string().min(1).max(200) }),
  status: 200,
  response: z.object(tokens),
  problems: { 401: 'The session has ended' },
});

export const getMe = defineEndpoint({
  id: 'auth.me',
  method: 'get',
  path: '/auth/me',
  summary: 'The signed-in user',
  tag: 'auth',
  access: 'user',
  status: 200,
  response: UserSchema,
});

export const forgotPassword = defineEndpoint({
  id: 'auth.forgotPassword',
  method: 'post',
  path: '/auth/forgot-password',
  summary:
    'Send a code to reset the password. The answer does not say whether the address is known',
  tag: 'auth',
  access: 'public',
  body: z.object({ email: emailInput }),
  status: 200,
  response: z.object({ success: z.literal(true) }),
  problems: TOO_MANY,
});

export const verifyCode = defineEndpoint({
  id: 'auth.otpVerify',
  method: 'post',
  path: '/auth/otp/verify',
  summary: 'Check a one-time code',
  tag: 'auth',
  access: 'public',
  body: z.object({ target: emailInput, code: z.string().regex(/^\d{6}$/), purpose }),
  status: 200,
  response: z.object({ success: z.boolean() }),
  problems: TOO_MANY,
});

export const resendCode = defineEndpoint({
  id: 'auth.otpResend',
  method: 'post',
  path: '/auth/otp/resend',
  summary: 'Send a new code, at most once a minute',
  tag: 'auth',
  access: 'public',
  body: z.object({ target: emailInput, purpose }),
  status: 200,
  response: z.object({ success: z.literal(true), retryAfterSec: z.int().nonnegative() }),
  problems: TOO_MANY,
});
