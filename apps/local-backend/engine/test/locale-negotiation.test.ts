import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { Engine } from '../src/engine.ts';
import { openBackend } from '../src/folder.ts';
import { tempDir } from './helpers.ts';

it('AC-M3: negotiates case, regions, preferences, direction and field fallback', async () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'backend.json'), JSON.stringify({ name: 'locales', content: { locales: ['en', 'ar', 'ar-EG', 'es', 'pa-Arab', 'ku-Latn'], defaultLocale: 'en' }, contentTypes: [{ name: 'article', localized: true, fields: [{ name: 'title', type: 'string' }, { name: 'summary', type: 'string' }], seed: [{ slug: 'hello', status: 'published', values: { en: { title: 'Hello', summary: 'Default' }, ar: { title: 'Arabic' }, 'ar-EG': { summary: 'Egypt' }, es: { title: 'Hola' } } }] }] }));
  const engine = Engine.start(openBackend(dir));
  try {
    for (const [query, headers, locale, direction, title, summary] of [
      ['locale=AR', {}, 'ar', 'rtl', 'Arabic', 'Default'],
      ['locale=ar-EG', {}, 'ar-EG', 'rtl', 'Arabic', 'Egypt'],
      ['locale=es-419', {}, 'es', 'ltr', 'Hola', 'Default'],
      ['', { 'accept-language': 'ar-SA,en;q=0.5' }, 'ar', 'rtl', 'Arabic', 'Default'],
      ['', { 'accept-language': 'ar;q=0.2,es;q=0.8' }, 'es', 'ltr', 'Hola', 'Default'],
      ['', { 'accept-language': 'ar;q=0,zz' }, 'en', 'ltr', 'Hello', 'Default'],
      ['locale=pa-Arab', {}, 'pa-Arab', 'rtl', 'Hello', 'Default'],
      ['locale=ku-Latn', {}, 'ku-Latn', 'ltr', 'Hello', 'Default'],
    ] as const) {
      const response = await engine.handle({ method: 'GET', path: '/content/article/hello', url: '/content/article/hello', query: new URLSearchParams(query), headers, bodyText: '', ip: '127.0.0.1' });
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ locale, dir: direction, fields: { title, summary } });
    }
    const response = await engine.handle({ method: 'GET', path: '/content/article', url: '/content/article', query: new URLSearchParams('locale=zz-ZZ'), headers: {}, bodyText: '', ip: '127.0.0.1' });
    expect(response.status).toBe(400);
  } finally { engine.close(); }
});
