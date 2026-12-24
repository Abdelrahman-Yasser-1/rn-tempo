import type { Core } from '@strapi/strapi';

const config = (): Core.Config.Plugin => ({
  upload: {
    config: {
      // The same limit as in the portal.
      sizeLimit: 5 * 1024 * 1024,
      // What the API passes on to the app. See `api/src/features/content/strapi/media.ts`.
      security: { allowedTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] },
    },
  },
});

export default config;
