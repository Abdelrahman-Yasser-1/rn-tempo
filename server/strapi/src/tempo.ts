import type { Core } from '@strapi/strapi';

/** The languages of the app. `en` is Strapi's own default. */
const LOCALES = [
  { code: 'en', name: 'English' },
  { code: 'ar', name: 'Arabic' },
  { code: 'es', name: 'Spanish' },
  { code: 'de', name: 'German' },
  { code: 'fr', name: 'French' },
];

export async function addLocales(strapi: Core.Strapi): Promise<void> {
  const locales = strapi.plugin('i18n').service('locales');
  for (const locale of LOCALES) {
    if (!(await locales.findByCode(locale.code))) {
      await locales.create(locale);
    }
  }
}

const TOKEN_NAME = 'Tempo API';

/**
 * Lets the API in `server/api` read what is published. Both sides get the token from their environment, so
 * nobody copies it by hand, and a new value replaces the old one at the next start.
 */
export async function saveApiToken(strapi: Core.Strapi, token: string): Promise<void> {
  const tokens = strapi.db.query('admin::api-token');
  const data = {
    name: TOKEN_NAME,
    description: 'Read-only. It comes from STRAPI_TOKEN and is replaced at every start.',
    kind: 'content-api',
    type: 'read-only',
    accessKey: strapi.service('admin::api-token').hash(token),
    lifespan: null,
    expiresAt: null,
  };
  const existing = await tokens.findOne({ where: { name: TOKEN_NAME } });
  await (existing ? tokens.update({ where: { id: existing.id }, data }) : tokens.create({ data }));
}
