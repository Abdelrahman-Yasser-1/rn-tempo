import { i18n, initI18nInstance } from './i18n';
import { resources } from './resources';

/** Keys (`password.wrong`) whose text is empty. */
function emptyTexts(value: object): string[] {
  return (Object.entries(value) as [string, unknown][]).flatMap(([key, child]) => {
    if (typeof child === 'object' && child !== null) {
      return emptyTexts(child).map((sub) => `${key}.${sub}`);
    }
    return child === '' ? [key] : [];
  });
}

describe('i18n resources', () => {
  test('en and ar expose the same namespaces and key sets', () => {
    // Plural forms differ per language (`en` has two, `ar` six), so compare the base keys.
    const keys = (value: object): string[] => [
      ...new Set(
        (Object.entries(value) as [string, unknown][]).flatMap(([key, child]) =>
          typeof child === 'object' && child !== null
            ? keys(child).map((sub) => `${key}.${sub}`)
            : [key.replace(/_(?:zero|one|two|few|many|other)$/, '')],
        ),
      ),
    ];

    expect(Object.keys(resources.ar)).toEqual(Object.keys(resources.en));
    for (const namespace of Object.keys(resources.en) as (keyof typeof resources.en)[]) {
      expect(keys(resources.ar[namespace])).toEqual(keys(resources.en[namespace]));
    }
  });

  // `yarn i18n:check` adds a new key to the other languages with an empty text, and then passes.
  test.each(Object.entries(resources))('has a text for every key in %s', (_, texts) => {
    expect(emptyTexts(texts)).toEqual([]);
  });

  test('includes every contract C11 namespace', () => {
    const namespaces = Object.keys(resources.en);

    expect(namespaces).toEqual(
      expect.arrayContaining([
        'account',
        'app',
        'app-lock', // @tempo-feature:app-lock
        'auth',
        'common',
        'errors',
        'help', // @tempo-feature:help-center
        'home',
        'items', // @tempo-feature:samples
        'notifications', // @tempo-feature:notification-center
        'profile',
        'settings',
        'validation',
        'whats-new', // @tempo-feature:cms
      ]),
    );
  });

  test('translates, falls back to en and switches language', async () => {
    // Namespaces are empty until feature code references keys (the extractor prunes unused ones).
    const translate = i18n.t as (key: string, options?: object) => string;
    await initI18nInstance('ar');
    i18n.addResource('en', 'common', 'hello', 'Hello');
    i18n.addResource('ar', 'errors', 'network', 'لا يوجد اتصال');

    expect(translate('hello')).toBe('Hello');
    expect(translate('network', { ns: 'errors' })).toBe('لا يوجد اتصال');

    await initI18nInstance('en');
    expect(i18n.language).toBe('en');
  });
});
