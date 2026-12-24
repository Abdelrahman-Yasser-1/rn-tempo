import type { Router } from 'express';

import { Problem } from '../../../shared/problem.ts';
import type { StrapiClient } from './client.ts';

/** One name in Strapi's folder, of a kind that is never a page or a script. */
const NAME = /^[\w-][\w.-]{0,200}\.(?:png|jpe?g|webp|gif)$/i;
const TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/** The app never talks to Strapi, so its pictures come through here as well. */
export function strapiMediaRoutes(router: Router, client: StrapiClient): void {
  router.get('/media/:name', async ({ params: { name } }, response) => {
    response.locals['route'] = '/api/v1/media/:name';
    const picture = NAME.test(name) ? await client.picture(name) : undefined;
    if (!picture || !TYPES.includes(picture.type)) {
      throw new Problem(404, 'Not found');
    }
    // "Replace media" in Strapi keeps the address, so nobody may keep a picture for ever.
    response
      .set('Cache-Control', 'public, max-age=3600')
      .type(picture.type)
      .send(Buffer.from(picture.bytes));
  });
}
