import type { Core } from '@strapi/strapi';

import { required } from '../src/required';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Server => ({
  host: env('HOST', '0.0.0.0'),
  port: env.int('PORT', 1337),
  // Where the browser finds the admin.
  url: env('PUBLIC_URL', 'http://localhost:1337'),
  // HTTPS ends at the proxy, which says so in a header.
  proxy: { koa: env.bool('BEHIND_PROXY', false) },
  app: { keys: required('APP_KEYS').split(',') },
});

export default config;
