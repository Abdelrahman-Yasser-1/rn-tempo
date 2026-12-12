import { matchScore } from './matching';

export const GUIDE_SCREENS = ['home', 'endpoints', 'data', 'requests', 'traffic', 'settings', 'connect'] as const;
export type GuideScreen = typeof GUIDE_SCREENS[number];
const LEVELS = ['basics', 'testing', 'observe', 'advanced'] as const;
export type GuidePage = Readonly<{
  id: string; title: string; summary: string; screens: readonly GuideScreen[];
  keywords: readonly string[]; level: typeof LEVELS[number]; body: string;
  /** Optional "How do I…" questions that search matches and the palette shows in place of the title. */
  questions: readonly string[];
}>;
/** A search hit: the page, and the question that matched better than its title, if any. */
export type GuideHit = Readonly<{ page: GuidePage; question?: string }>;
const isScreen = (value: string): value is GuideScreen => GUIDE_SCREENS.some(screen => screen === value);
const isLevel = (value: string): value is GuidePage['level'] => LEVELS.some(level => level === value);

/** Deliberately small front matter subset: single-line strings and inline string lists. */
export function parseGuidePage(id: string, source: string): GuidePage {
  const fail = (): never => { throw new Error(`Invalid guide front matter: ${id}`); };
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/.exec(source.replace(/\r\n?/g, '\n'));
  if (!match) return fail();
  const fields = new Map<string, string>();
  for (const line of (match[1] ?? '').split('\n')) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const field = /^([a-z]+):\s*(.+?)\s*$/.exec(line);
    if (!field?.[1] || !field[2] || fields.has(field[1])) return fail();
    fields.set(field[1], field[2].replace(/\s+#.*$/, '').trim());
  }
  const scalar = (key: string): string => {
    const raw = fields.get(key);
    if (!raw) return fail();
    const value = raw.replace(/^(["'])(.*)\1$/, '$2').trim();
    return value || fail();
  };
  const list = (key: string, optional = false): string[] => {
    if (optional && !fields.has(key)) return [];
    const raw = scalar(key);
    if (!raw.startsWith('[') || !raw.endsWith(']')) return fail();
    const values = raw.slice(1, -1).split(',').map(value => value.trim().replace(/^(["'])(.*)\1$/, '$2'));
    if (values.some(value => !value)) return fail();
    return values;
  };
  const known = new Set(['title', 'summary', 'screen', 'keywords', 'level', 'questions']);
  if ([...fields.keys()].some(key => !known.has(key))) return fail();
  const screens = list('screen');
  const level = scalar('level');
  const body = (match[2] ?? '').trim();
  if (!screens.every(isScreen) || !isLevel(level) || !body || !id) return fail();
  return { id, title: scalar('title'), summary: scalar('summary'), screens, keywords: list('keywords'), level, body,
    questions: list('questions', true) };
}
export function searchPages(pages: readonly GuidePage[], query: string): GuidePage[] {
  return searchHits(pages, query).map(hit => hit.page);
}
/** Ranks each page once, by its title or by its best question, whichever matches better. */
export function searchHits(pages: readonly GuidePage[], query: string): GuideHit[] {
  return pages.map(page => {
    const extra = `${page.summary} ${page.keywords.join(' ')} ${page.questions.join(' ')} ${page.body}`;
    const titleScore = matchScore(page.title, extra, query);
    const best = page.questions.map(question => ({ question, score: matchScore(question, page.title, query) }))
      .reduce<{ question?: string; score: number }>((top, entry) => (entry.score > top.score ? entry : top), { score: -1 });
    return best.question !== undefined && best.score > titleScore && query.trim()
      ? { hit: { page, question: best.question }, score: best.score }
      : { hit: { page }, score: titleScore };
  }).filter(entry => entry.score >= 0).sort((a, b) => b.score - a.score).map(entry => entry.hit);
}
