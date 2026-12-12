import { matchScore } from './matching';

export const GUIDE_SCREENS = ['home', 'endpoints', 'data', 'requests', 'traffic', 'settings', 'connect'] as const;
export type GuideScreen = typeof GUIDE_SCREENS[number];
const LEVELS = ['basics', 'testing', 'observe', 'advanced'] as const;
export type GuidePage = Readonly<{
  id: string; title: string; summary: string; screens: readonly GuideScreen[];
  keywords: readonly string[]; level: typeof LEVELS[number]; body: string;
}>;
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
  const list = (key: string): string[] => {
    const raw = scalar(key);
    if (!raw.startsWith('[') || !raw.endsWith(']')) return fail();
    const values = raw.slice(1, -1).split(',').map(value => value.trim().replace(/^(["'])(.*)\1$/, '$2'));
    if (values.some(value => !value)) return fail();
    return values;
  };
  const screens = list('screen');
  const level = scalar('level');
  const body = (match[2] ?? '').trim();
  if (!screens.every(isScreen) || !isLevel(level) || !body || !id) return fail();
  return { id, title: scalar('title'), summary: scalar('summary'), screens, keywords: list('keywords'), level, body };
}
export function searchPages(pages: readonly GuidePage[], query: string): GuidePage[] {
  return pages.map(page => ({ page, score: matchScore(page.title, `${page.summary} ${page.keywords.join(' ')} ${page.body}`, query) }))
    .filter(entry => entry.score >= 0).sort((a, b) => b.score - a.score).map(entry => entry.page);
}
