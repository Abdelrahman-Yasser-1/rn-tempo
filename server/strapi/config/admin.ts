import type { Core } from '@strapi/strapi';

import { required } from '../src/required';

const config = (): Core.Config.Admin => ({
  auth: { secret: required('ADMIN_JWT_SECRET') },
  apiToken: { salt: required('API_TOKEN_SALT') },
  transfer: { token: { salt: required('TRANSFER_TOKEN_SALT') } },
  secrets: { encryptionKey: required('ENCRYPTION_KEY') },
  // No surveys and no advertisements for the paid plans.
  flags: { nps: false, promoteEE: false },
});

export default config;
