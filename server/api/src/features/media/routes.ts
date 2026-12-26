import type { Response, Router } from 'express';

import type { AppDeps } from '../../app.ts';
import { uploadMedia } from '../../contract/admin/media.ts';
import type { AdminMount } from '../../shared/admin-mount.ts';
import { Problem } from '../../shared/problem.ts';
import { readPicture } from './pictures.ts';

export function mediaAdminRoutes(mount: AdminMount, { media }: Pick<AppDeps, 'media'>): void {
  mount.write(uploadMedia, async ({ admin, body }, tables) => {
    const { bytes, name, type, width, height } = readPicture(body.data);
    await media.put(name, bytes, type);
    await tables.Media.create({ name, type, width, height, savedBy: admin.name });
    return {
      reply: { name, type, width, height },
      audit: { action: 'media.add', target: `media:${name}` },
    };
  });
}

/** A name never gets other bytes, so a phone can keep them. */
export function sendPicture(response: Response, type: string, bytes: Uint8Array): void {
  response
    .set('Cache-Control', 'public, max-age=31536000, immutable')
    .type(type)
    .send(Buffer.from(bytes));
}

/** Sends pictures, not JSON, so it is not in the contract. */
export function mediaRoutes(router: Router, { db, media }: Pick<AppDeps, 'db' | 'media'>): void {
  router.get('/media/:name', async ({ params: { name } }, response) => {
    response.locals['route'] = '/api/v1/media/:name';
    // The table first: a bucket can answer 403 for a name that it does not have.
    const known = await db.orm.public.Media.where({ name }).first();
    const bytes = known ? await media.get(known.name) : undefined;
    if (!known || !bytes) {
      throw new Problem(404, 'Not found');
    }
    sendPicture(response, known.type, bytes);
  });
}
