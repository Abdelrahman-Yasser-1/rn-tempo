import { z } from 'zod';

import { defineEndpoint } from './endpoint.ts';

const TEXT_MAX = 200;

/** Lower case without outer spaces, so that `Nour@Example.com` and `nour@example.com` are one address. */
export const emailInput = z.string().trim().toLowerCase().max(TEXT_MAX).pipe(z.email());
export const usernameInput = z.string().trim().toLowerCase().min(1).max(50);
const nameInput = z.string().trim().min(2).max(50);
/** The same rules as the app's `passwordSchema`. */
export const passwordInput = z
  .string()
  .min(8)
  .max(TEXT_MAX)
  .regex(/\p{L}/u, 'needs a letter')
  .regex(/\d/, 'needs a number');

export const UserSchema = z
  .object({
    id: z.int(),
    username: z.string(),
    email: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    gender: z.string(),
    image: z.string().meta({ description: 'The address of the photo, or empty' }),
  })
  .meta({ id: 'User' });

export const addUser = defineEndpoint({
  id: 'users.add',
  method: 'post',
  path: '/users/add',
  summary: 'Register, and send a code to confirm the address',
  tag: 'users',
  access: 'public',
  body: z.object({
    firstName: nameInput,
    lastName: nameInput,
    username: usernameInput,
    email: emailInput,
    password: passwordInput,
  }),
  status: 201,
  response: UserSchema,
  problems: { 422: 'The username or email is taken', 429: 'Too many requests' },
});

export const updateUser = defineEndpoint({
  id: 'users.update',
  method: 'put',
  path: '/users/:id',
  summary: 'Change the own profile',
  tag: 'users',
  access: 'user',
  params: z.object({
    id: z.coerce
      .number()
      .int()
      .min(1)
      .max(2 ** 31 - 1),
  }),
  body: z.object({
    firstName: nameInput.optional(),
    lastName: nameInput.optional(),
    email: emailInput.optional(),
    gender: z.string().trim().max(50).optional(),
    image: z
      .url({ protocol: /^https?$/ })
      .or(z.literal(''))
      .optional()
      .meta({ description: 'An https address. Upload a photo with `PUT /auth/me/photo`' }),
  }),
  status: 200,
  response: UserSchema,
  problems: { 403: 'It is the profile of someone else', 422: 'The email is taken' },
});
