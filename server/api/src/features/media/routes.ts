import { randomBytes } from 'node:crypto';

import type { Router } from 'express';
import { imageSize } from 'image-size';

import type { AppDeps } from '../../app.ts';
import { uploadMedia } from '../../contract/admin/media.ts';
import type { AdminMount } from '../../shared/admin-mount.ts';
import { Problem } from '../../shared/problem.ts';

const TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
} as const;
type Extension = keyof typeof TYPES;

const isExtension = (text: string | undefined): text is Extension =>
  text !== undefined && Object.hasOwn(TYPES, text);

/** A phone stores an upright photo on its side. From this number on, width and height are swapped. */
const FIRST_ON_ITS_SIDE = 5;

/** What the bytes are, whatever the sender calls them. */
function inspect(bytes: Uint8Array): { extension: Extension; width: number; height: number } {
  try {
    const { type, width, height, orientation = 1 } = imageSize(bytes);
    if (isExtension(type) && width > 0 && height > 0) {
      return orientation >= FIRST_ON_ITS_SIDE
        ? { extension: type, width: height, height: width }
        : { extension: type, width, height };
    }
  } catch {
    // Not a picture, or a broken one.
  }
  throw new Problem(400, 'The request is not valid', {
    errors: [{ path: 'data', message: 'Use a PNG, JPEG, WebP or GIF picture' }],
  });
}

export function mediaAdminRoutes(mount: AdminMount, { media }: Pick<AppDeps, 'media'>): void {
  mount.write(uploadMedia, async ({ admin, body }, tables) => {
    const bytes = new Uint8Array(Buffer.from(body.data, 'base64'));
    const { extension, width, height } = inspect(bytes);
    const type = TYPES[extension];
    const name = `${randomBytes(16).toString('hex')}.${extension}`;
    await media.put(name, bytes, type);
    await tables.Media.create({ name, type, width, height, savedBy: admin.name });
    return {
      reply: { name, type, width, height },
      audit: { action: 'media.add', target: `media:${name}` },
    };
  });
}

/** Sends pictures, not JSON, so it is not in the contract. A name never gets other bytes. */
export function mediaRoutes(router: Router, { db, media }: Pick<AppDeps, 'db' | 'media'>): void {
  router.get('/media/:name', async ({ params: { name } }, response) => {
    response.locals['route'] = '/api/v1/media/:name';
    // The table first: a bucket can answer 403 for a name that it does not have.
    const known = await db.orm.public.Media.where({ name }).first();
    const bytes = known ? await media.get(known.name) : undefined;
    if (!known || !bytes) {
      throw new Problem(404, 'Not found');
    }
    response
      .set('Cache-Control', 'public, max-age=31536000, immutable')
      .type(known.type)
      .send(Buffer.from(bytes));
  });
}
