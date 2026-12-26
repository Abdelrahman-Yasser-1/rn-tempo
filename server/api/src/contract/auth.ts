import { z } from 'zod';

import { defineEndpoint } from './endpoint.ts';
import { PICTURE_BODY_LIMIT, pictureData } from './picture.ts';
import { emailInput, passwordInput, usernameInput, UserSchema } from './users.ts';

const tokens = { accessToken: z.string(), refreshToken: z.string() };
const refreshTokenInput = z.string().min(1).max(200);
/** Not the rules for a new one: an old password can be older than the rules. */
const oldPasswordInput = z.string().min(1).max(200);
const purpose = z.enum(['register', 'reset-password']);
const codeInput = z.string().regex(/^\d{6}$/);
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
    password: oldPasswordInput,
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
  body: z.object({ refreshToken: refreshTokenInput }),
  status: 200,
  response: z.object(tokens),
  problems: { 401: 'The session has ended' },
});

export const logout = defineEndpoint({
  id: 'auth.logout',
  method: 'post',
  path: '/auth/logout',
  summary: 'End the session of a refresh token. A token that is not known gets the same answer',
  tag: 'auth',
  access: 'public',
  body: z.object({ refreshToken: refreshTokenInput }),
  status: 200,
  response: z.object({ success: z.literal(true) }),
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
  summary: 'Check a one-time code. A code for a new password stays valid until the reset uses it',
  tag: 'auth',
  access: 'public',
  body: z.object({ target: emailInput, code: codeInput, purpose }),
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

export const resetPassword = defineEndpoint({
  id: 'auth.resetPassword',
  method: 'post',
  path: '/auth/reset-password',
  summary: 'Set a new password with the code from the mail. It ends every session of the person',
  tag: 'auth',
  access: 'public',
  body: z.object({ email: emailInput, code: codeInput, password: passwordInput }),
  status: 200,
  response: z.object({
    success: z.boolean().meta({ description: '`false` when the code is wrong, used or too old' }),
  }),
  problems: TOO_MANY,
});

export const changePassword = defineEndpoint({
  id: 'auth.changePassword',
  method: 'post',
  path: '/auth/change-password',
  summary: 'Change the password. It ends every session, and answers with a new one',
  tag: 'auth',
  access: 'user',
  body: z.object({ currentPassword: oldPasswordInput, password: passwordInput }),
  status: 200,
  response: z.object(tokens),
  problems: { 422: 'The current password is wrong', ...TOO_MANY },
});

/** A POST, because some proxies drop the body of a DELETE. */
export const setPhoto = defineEndpoint({
  id: 'auth.setPhoto',
  method: 'put',
  path: '/auth/me/photo',
  summary: 'Set the own photo, or remove it with `null`. PNG, JPEG, WebP or GIF of up to 5 MB',
  tag: 'auth',
  access: 'user',
  body: z.object({ data: pictureData.nullable() }),
  bodyLimit: PICTURE_BODY_LIMIT,
  status: 200,
  response: UserSchema,
  problems: { 413: 'The photo is too large', ...TOO_MANY },
});

export const deleteAccount = defineEndpoint({
  id: 'auth.deleteAccount',
  method: 'post',
  path: '/auth/delete-account',
  summary: 'Delete the own account, with everything that belongs to it',
  tag: 'auth',
  access: 'user',
  body: z.object({ password: oldPasswordInput }),
  status: 200,
  response: z.object({ success: z.literal(true) }),
  problems: { 422: 'The password is wrong', ...TOO_MANY },
});
