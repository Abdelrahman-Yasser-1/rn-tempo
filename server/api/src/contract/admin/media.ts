import { z } from 'zod';

import { defineEndpoint } from '../endpoint.ts';

/** Five megabytes, which are a third more in base64. */
const MAX_BASE64 = Math.ceil((5 * 1024 * 1024) / 3) * 4;

/** SVG is not here: it can hold scripts. */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;

export const uploadMedia = defineEndpoint({
  id: 'media.add',
  method: 'post',
  path: '/admin/media',
  summary: 'Upload a picture of up to 5 MB: PNG, JPEG, WebP or GIF',
  tag: 'portal content',
  access: { permission: 'content:write' },
  body: z.object({
    data: z.string().min(1).max(MAX_BASE64).meta({ description: 'The bytes in base64' }),
  }),
  bodyLimit: '7mb',
  status: 201,
  response: z
    .object({
      name: z.string().meta({ description: 'Its address is `/api/v1/media/<name>`' }),
      type: z.enum(IMAGE_TYPES),
      width: z.int(),
      height: z.int(),
    })
    .meta({ id: 'Media' }),
});
