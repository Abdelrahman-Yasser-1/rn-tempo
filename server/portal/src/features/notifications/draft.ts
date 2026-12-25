import { sendNotification } from 'api/contract/admin/notifications.ts';
import { LOCALES, type Locale } from 'api/contract/content.ts';
import type { Topic } from 'api/contract/notifications.ts';

import type { NewNotification } from './notifications.ts';
import type { Person } from './PersonPicker.tsx';

export type Audience = 'everybody' | 'one';
type Text = Readonly<{ title: string; body: string }>;

/** What somebody typed so far. */
export type Draft = Readonly<{
  audience: Audience;
  person: Person | undefined;
  topic: Topic;
  texts: Readonly<Partial<Record<Locale, Text>>>;
  link: string;
}>;

export const EMPTY: Draft = {
  audience: 'everybody',
  person: undefined,
  topic: 'news',
  texts: {},
  link: '',
};

const NO_TEXT: Text = { title: '', body: '' };
export const draftText = (draft: Draft, locale: Locale): Text => draft.texts[locale] ?? NO_TEXT;

export const isFilled = (draft: Draft, locale: Locale): boolean => {
  const { title, body } = draftText(draft, locale);
  return title.trim() !== '' || body.trim() !== '';
};

/** The languages with a text. The others are left out: the app shows English there. */
export const filledTexts = (draft: Draft): Partial<Record<Locale, Text>> =>
  Object.fromEntries(
    LOCALES.filter((locale) => isFilled(draft, locale)).map((locale) => [
      locale,
      draftText(draft, locale),
    ]),
  );

type Checked = Readonly<{
  /** What to send, when nothing is wrong. */
  notification?: NewNotification;
  /** `to`, `link`, `en.title`, … */
  refused: ReadonlySet<string>;
}>;

/** Checks with the rules of the API, so that both say the same. */
export function check(draft: Draft): Checked {
  const { audience, person, topic, link } = draft;
  const result = sendNotification.body?.safeParse({
    to: audience === 'one' ? person?.id : null,
    topic,
    texts: filledTexts(draft),
    // People write a path with a slash at the start. The app has it without one.
    link: link.trim().replace(/^\/(?!\/)/, '') || null,
  });
  if (result?.success) {
    return { notification: result.data, refused: new Set() };
  }
  const paths =
    result?.error.issues.map(({ path }) => path.join('.').replace(/^texts\./, '')) ?? [];
  // English is missing as a whole.
  return {
    refused: new Set(paths.flatMap((path) => (path === 'en' ? ['en.title', 'en.body'] : path))),
  };
}
