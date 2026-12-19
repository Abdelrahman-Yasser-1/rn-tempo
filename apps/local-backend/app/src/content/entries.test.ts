import { describe, expect, it } from 'vitest';

import type { ContentConfig, ContentTypeDef, Definition, EntrySummary } from '../api/types';
import { directionOf, fieldTypeText, localeProblem, missingLocales, nextScheduled, typeSummary, withLocales } from './entries';

const config: ContentConfig = { mount: '/content/', locales: ['en', 'ar', 'he-IL'], defaultLocale: 'en', versionsKept: 10 };
const type: ContentTypeDef = { name: 'products', localized: true, entries: 14, fields: [] };
const entry = (over: Partial<EntrySummary>): EntrySummary => ({
  id: 1, type: 'products', slug: null, status: 'draft', publishAt: null, createdAt: '', updatedAt: '', version: 1, title: null, locales: ['en'], ...over,
});

describe('content entry helpers (T17.D2)', () => {
  it('AC-D2-103: knows which locales are written right to left, by their base code', () => {
    expect(['ar', 'ar-EG', 'he-IL', 'fa', 'ur_PK'].map(directionOf)).toEqual(['rtl', 'rtl', 'rtl', 'rtl', 'rtl']);
    expect(['en', 'fr', 'zh-Hant', 'pt-BR'].map(directionOf)).toEqual(['ltr', 'ltr', 'ltr', 'ltr']);
    // LOC-4: the script subtag wins over the base language, as in the engine.
    expect(['pa-Arab', 'ku-Arab', 'az-Arab'].map(directionOf)).toEqual(['rtl', 'rtl', 'rtl']);
    expect(['ku-Latn', 'ar-Latn', 'fa-Cyrl'].map(directionOf)).toEqual(['ltr', 'ltr', 'ltr']);
  });

  it('AC-D2-104: words a type like the design, and lists the languages an entry still misses', () => {
    expect(typeSummary(type, config)).toBe('14 entries · served at /content/products');
    expect(typeSummary({ ...type, entries: 1, singleton: true, localized: false }, config)).toBe('1 entry · served at /content/products · holds one entry · only in en');
    expect(fieldTypeText({ name: 'size', type: 'enum', enumValues: ['s'] })).toBe('One of a list · 1 value');
    expect(missingLocales(type, config, entry({ locales: ['en', 'ar'] }))).toEqual(['he-IL']);
    expect(missingLocales({ ...type, localized: false }, config, entry({}))).toEqual([]);
  });

  it('AC-D2-105: finds the next scheduled entry, checks a new locale code, and keeps the mount when changing locales', () => {
    const items = [entry({ id: 1, status: 'published', publishAt: '2026-01-01T00:00:00Z' }), entry({ id: 2, status: 'scheduled', publishAt: '2026-12-05T09:00:00Z' }), entry({ id: 3, status: 'scheduled', publishAt: '2026-12-02T09:00:00Z' })];
    expect(nextScheduled(items)?.id).toBe(3);
    expect(nextScheduled([])).toBeNull();
    expect(localeProblem(' ', ['en'])).toMatch(/Type a language code/);
    expect(localeProblem('english!', ['en'])).toMatch(/Use a language code/);
    expect(localeProblem('en', ['en'])).toBe('en is already a locale.');
    expect(localeProblem('pt-BR', ['en'])).toBeNull();
    const definition = { name: 'shop', content: { mount: '/cms', locales: ['en'], defaultLocale: 'en' } } as unknown as Definition;
    expect(withLocales(definition, ['en', 'fr'], 'fr')).toEqual({ name: 'shop', content: { mount: '/cms', locales: ['en', 'fr'], defaultLocale: 'fr' } });
  });
});
