import { getCmsClient, type CmsEntry } from '@services/cms';
import { SUPPORTED_LANGUAGES } from '@services/i18n/languages';

import { groupArticles, searchArticles, toArticle } from './articles';

const entry = (slug: string | null, title = 'Title', body = 'Body'): CmsEntry<'help-article'> => ({
  id: slug ?? 'none',
  slug,
  type: 'help-article',
  locale: 'en',
  availableLocales: ['en'],
  fallbackFields: [],
  fields: { title, body },
  updatedAt: '2026-01-01T00:00:00Z',
  publishedAt: null,
});

const search = (query: string, title: string, body = '') =>
  searchArticles([toArticle(entry('app-one', title, body))], query).length === 1;

describe('groupArticles', () => {
  const groupsOf = (...slugs: (string | null)[]) =>
    groupArticles(slugs.map((slug) => toArticle(entry(slug)))).map(({ id, articles }) => [
      id,
      articles.map(({ key }) => key),
    ]);

  test('AC-1: takes the group from the first word of the slug, in a fixed order', () => {
    expect(groupsOf('app-language', 'account-b', 'privacy-lock', 'account-a')).toEqual([
      ['account', ['account-b', 'account-a']],
      ['privacy', ['privacy-lock']],
      ['app', ['app-language']],
    ]);
  });

  test('AC-1: an article without a known group is under the other questions, never lost', () => {
    expect(groupsOf('refund-an-order', 'accounting', null, 'toString')).toEqual([
      ['other', ['refund-an-order', 'accounting', 'none', 'toString']],
    ]);
  });

  test('AC-1: there is no empty group', () => {
    expect(groupsOf()).toEqual([]);
  });
});

describe('searchArticles', () => {
  test('AC-2: an empty search keeps every article', () => {
    expect(search('  ', 'Anything')).toBe(true);
  });

  test('AC-2: finds words of the question and of the answer, in any order', () => {
    expect(search('PASSWORD forgot', 'I forgot it', 'Choose a new **password**.')).toBe(true);
    expect(search('password email', 'I forgot it', 'Choose a new **password**.')).toBe(false);
  });

  test.each([
    ['contrasena', 'He olvidado mi contraseña'],
    ['contraseña', 'HE OLVIDADO MI CONTRASEÑA'],
    ['reglages', 'Ouvrez Réglages'],
    ['grosse', 'Die Größe des Textes'],
    ['größe', 'Die Grösse des Textes'],
    ['اسمي', 'كيف أغيّر إسمي؟'],
    ['اغير', 'كيف أُغَيِّر اسمي؟'],
    ['كلمه', 'كلمة المرور'],
    ['علي', 'على الهاتف'],
    // Phones write a curly apostrophe by themselves.
    ['what’s', "Open What's new"],
  ])('AC-2: finds %s in "%s"', (query, title) => {
    expect(search(query, title)).toBe(true);
  });

  test('AC-2: reads the text and not the Markdown around it', () => {
    const body = 'See the [guide](https://example.com/secret).\n\n- First\n- Second';
    expect(search('guide second', 'Title', body)).toBe(true);
    expect(search('secret', 'Title', body)).toBe(false);
    expect(search('**', 'Title', 'A **bold** word')).toBe(false);
    expect(search('bold', 'Title', 'A b**old** word')).toBe(true);
  });
});

test('AC-5: an article that is shown in English says so', () => {
  const article = { ...entry('app-one'), locale: 'fr' };
  expect(toArticle(article).isInEnglish).toBe(false);
  expect(toArticle({ ...article, fallbackFields: ['body'] }).isInEnglish).toBe(true);
});

test.each(SUPPORTED_LANGUAGES)(
  'AC-1: the articles of the local backend are complete in %s',
  async (locale) => {
    const { items } = await getCmsClient().getEntries('help-article', { locale });
    const articles = items.map(toArticle);
    expect(articles).toHaveLength(8);
    expect(articles.filter(({ isInEnglish }) => isInEnglish)).toEqual([]);
    expect(groupArticles(articles).map(({ id }) => id)).toEqual(['account', 'privacy', 'app']);
  },
);
