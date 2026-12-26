import { NAMED_GROUPS, type GroupId } from '@features/help/constants';
import type { CmsEntry } from '@services/cms';
import { inlineToText, parseMarkdown } from '@shared/utils/markdown';

export type Article = Readonly<{
  key: string;
  group: GroupId;
  question: string;
  /** Markdown. */
  answer: string;
  /** The team has not translated all of it, so the English text is shown. */
  isInEnglish: boolean;
  /** Question and answer, ready for `searchArticles`. */
  searchText: string;
}>;

export type ArticleGroup = Readonly<{ id: GroupId; articles: readonly Article[] }>;

const MARKS = /\p{M}/gu;

/**
 * One spelling for what people type in different ways: without capitals, accents and Arabic vowel
 * signs, and with one form for letters that are often mixed up.
 */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(MARKS, '')
    .toLowerCase()
    .replaceAll('ß', 'ss')
    .replaceAll('œ', 'oe')
    .replaceAll('’', "'")
    .replaceAll('ـ', '')
    .replaceAll('ى', 'ي')
    .replaceAll('ة', 'ه');
}

/** The words of an answer, without the Markdown signs and the addresses of links. */
function toPlainText(markdown: string): string {
  return parseMarkdown(markdown)
    .map((block) =>
      block.type === 'list'
        ? block.items.map((item) => inlineToText(item)).join(' ')
        : inlineToText(block.children),
    )
    .join(' ');
}

function groupOf(slug: string | null): GroupId {
  const firstWord = slug?.split('-', 1)[0];
  return NAMED_GROUPS.find((group) => group === firstWord) ?? 'other';
}

/** Prepares an entry once, so that typing in the search field only compares text. */
export function toArticle({
  id,
  slug,
  fallbackFields,
  fields: { title, body },
}: CmsEntry<'help-article'>): Article {
  return {
    key: slug ?? String(id),
    group: groupOf(slug),
    question: title,
    answer: body,
    isInEnglish: fallbackFields.length > 0,
    searchText: fold(`${title} ${toPlainText(body)}`),
  };
}

/** The articles that have every word of the query. An empty query keeps all of them. */
export function searchArticles(articles: readonly Article[], query: string): readonly Article[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return articles.filter(({ searchText }) => words.every((word) => searchText.includes(word)));
}

/** Groups in the order of the screen, without empty ones. Inside a group the server's order stays. */
export function groupArticles(articles: readonly Article[]): readonly ArticleGroup[] {
  return [...NAMED_GROUPS, 'other' as const]
    .map((id) => ({ id, articles: articles.filter(({ group }) => group === id) }))
    .filter((group) => group.articles.length > 0);
}
