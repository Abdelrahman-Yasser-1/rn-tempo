import type { Core } from '@strapi/strapi';

import { required } from './required';
import { addLocales, saveApiToken } from './tempo';

export default {
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await addLocales(strapi);
    await saveApiToken(strapi, required('STRAPI_TOKEN'));
  },
};
