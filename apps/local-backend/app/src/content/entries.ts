import type { ContentConfig, ContentFieldDef, ContentTypeDef, Definition, EntrySummary } from '../api/types';
import { TYPE_WORDS } from '../lib/content';

// The engine's rule decides a locale's direction, so the app and the public API agree (LOC-4: `pa-Arab` is right to left).
export { directionOf } from '../../../engine/src/shared/locales';

/** Tabs shown before the rest go behind a menu. */
export const MAX_LOCALE_TABS = 8;

/**
 * The locale tabs to show and the ones behind the "More" menu. With up to eight locales every one has a tab. With more,
 * the first eight do, and a picked locale from the menu takes the last tab so the open one is always a tab.
 */
export function visibleLocales(locales: readonly string[], active: string): { shown: string[]; more: string[] } {
  if (locales.length <= MAX_LOCALE_TABS) return { shown: [...locales], more: [] };
  const shown = locales.slice(0, MAX_LOCALE_TABS);
  if (!shown.includes(active) && locales.includes(active)) shown[MAX_LOCALE_TABS - 1] = active;
  return { shown, more: locales.filter((code) => !shown.includes(code)) };
}

/** The words for a direction, as the design writes them. */
export const DIRECTION_WORDS = { ltr: 'left to right', rtl: 'right to left' } as const;

/** A locale's name in its own language (`ar` is العربية), or the code when the runtime cannot name it. */
export function localeName(locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'language' }).of(locale) ?? locale;
  } catch {
    return locale;
  }
}

/** Fields whose text is written in the locale, so they follow its direction. A number, date, file or JSON stays left to right. */
export const followsDirection = (field: ContentFieldDef): boolean => field.type === 'string' || field.type === 'text' || field.type === 'richText' || field.type === 'list';

/** Where a type's published entries are served: the content mount and the type name. */
export const servedAt = (config: ContentConfig, type: ContentTypeDef): string => `/${config.mount.replace(/^\/+|\/+$/g, '')}/${type.name}`;

const entriesWord = (count: number): string => `${String(count)} ${count === 1 ? 'entry' : 'entries'}`;

/** The line under a type's name: how many entries it has and where they are served (D7). */
export function typeSummary(type: ContentTypeDef, config: ContentConfig): string {
  const parts = [entriesWord(type.entries ?? 0), `served at ${servedAt(config, type)}`];
  if (type.singleton === true) parts.push('holds one entry');
  if (type.localized !== true) parts.push(`only in ${config.defaultLocale}`);
  return parts.join(' · ');
}

/** The type of a field as the fields table words it (`One of a list · 3 values`). */
export function fieldTypeText(field: ContentFieldDef): string {
  const words = TYPE_WORDS[field.type];
  return field.type === 'enum' ? `${words} · ${String(field.enumValues?.length ?? 0)} ${field.enumValues?.length === 1 ? 'value' : 'values'}` : words;
}

/** The locales a localized type's entry has no text in yet. */
export const missingLocales = (type: ContentTypeDef, config: ContentConfig, entry: EntrySummary): string[] =>
  type.localized === true ? config.locales.filter((code) => !entry.locales.includes(code)) : [];

/** The entry that goes live next among scheduled ones, or `null` when none is scheduled. */
export function nextScheduled(items: readonly EntrySummary[]): EntrySummary | null {
  let next: EntrySummary | null = null;
  for (const item of items) {
    if (item.status !== 'scheduled' || item.publishAt === null) continue;
    if (next?.publishAt == null || Date.parse(item.publishAt) < Date.parse(next.publishAt)) next = item;
  }
  return next;
}

/** A locale code the engine takes: letters, then optional parts after a hyphen (`en`, `pt-BR`, `zh-Hant`). */
export function localeProblem(code: string, locales: readonly string[]): string | null {
  const value = code.trim();
  if (value === '') return 'Type a language code, such as fr or pt-BR.';
  if (!/^[a-zA-Z]{2,8}(-[a-zA-Z0-9]{1,8})*$/.test(value)) return 'Use a language code such as fr, de or pt-BR.';
  if (locales.includes(value)) return `${value} is already a locale.`;
  return null;
}

/** The definition with new content locales, keeping the rest of its content settings (the mount). */
export function withLocales(definition: Definition, locales: readonly string[], defaultLocale: string): Definition {
  const content = typeof definition.content === 'object' && definition.content !== null ? (definition.content as Record<string, unknown>) : {};
  return { ...definition, content: { ...content, locales: [...locales], defaultLocale } };
}
