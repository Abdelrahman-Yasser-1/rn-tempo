import { expect, it } from 'vitest';
import { FRAMEWORKS } from '../lib/snippets';
import { guidePages, type GuidePage } from './index';
import { QUICK_START_PREFIX, quickStartFor } from './quickStarts';

const page = (id: string): GuidePage => ({
  id, title: id, summary: 's', screens: ['connect'], keywords: [], level: 'basics', body: 'b', questions: [],
});

it('AC-8 J8 finds the quick start for a framework by its page id, and nothing when there is none', () => {
  const pages = [page('connect'), page('quickstart-flutter')];
  expect(quickStartFor('flutter', pages)?.id).toBe('quickstart-flutter');
  expect(quickStartFor('kotlin', pages)).toBeUndefined();
});

it('AC-8 J8 every quick start page names a framework that Connect offers', () => {
  const ids = new Set<string>(FRAMEWORKS.map((item) => item.id));
  for (const entry of guidePages().filter((candidate) => candidate.id.startsWith(QUICK_START_PREFIX)))
    expect(ids, `${entry.id} should be quickstart-<framework id>`).toContain(entry.id.slice(QUICK_START_PREFIX.length));
});
