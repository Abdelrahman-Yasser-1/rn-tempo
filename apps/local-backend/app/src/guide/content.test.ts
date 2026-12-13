import { expect, it } from 'vitest';
import { GUIDE_SCREENS, guidePages, pageFor } from './index';
import { parseGuidePage } from './parser';

const sources = import.meta.glob<string>('../../../guide/*.md', { query: '?raw', import: 'default', eager: true });
const components = import.meta.glob<string>('../**/*.tsx', { query: '?raw', import: 'default', eager: true });
it('AC-6: every guide parses with complete metadata, valid screens and a unique filename id', () => {
  const ids: string[] = [];
  for (const [path, source] of Object.entries(sources)) {
    const id = path.slice(path.lastIndexOf('/') + 1, -3);
    const page = parseGuidePage(id, source);
    ids.push(page.id);
    expect(page.title, path).not.toBe('');
    expect(page.summary, path).not.toBe('');
    expect(page.keywords.length, path).toBeGreaterThan(0);
    expect(['basics', 'testing', 'observe', 'advanced'], path).toContain(page.level);
    expect(page.screens.length, path).toBeGreaterThan(0);
    for (const screen of page.screens) expect(GUIDE_SCREENS, path).toContain(screen);
    const words = page.body.split(/\s+/).length;
    expect(words, path).toBeGreaterThanOrEqual(80);
    expect(words, path).toBeLessThanOrEqual(250);
  }
  expect(new Set(ids).size).toBe(ids.length);
  expect(guidePages()).toHaveLength(ids.length);
});
it('AC-6: every screen has an introductory guide', () => {
  for (const screen of GUIDE_SCREENS) expect(pageFor(screen)?.screens, screen).toContain(screen);
});
it('AC-6: J7 a screen opens on its own page, not a recipe or reference page that sorts first', () => {
  for (const screen of GUIDE_SCREENS) {
    if (guidePages().some(page => page.id === screen)) expect(pageFor(screen)?.id, screen).toBe(screen);
  }
});
it('AC-6: every literal HelpLink and HelpIcon page resolves', () => {
  const ids = new Set(guidePages().map(page => page.id));
  const link = /<(?:HelpLink|HelpIcon)\b[^>]*?\bpage\s*=\s*(?:"([^"]+)"|'([^']+)'|\{\s*['"]([^'"]+)['"]\s*\})/g;
  for (const [path, source] of Object.entries(components)) {
    for (const match of source.matchAll(link)) {
      const id = match[1] ?? match[2] ?? match[3] ?? '';
      expect(ids.has(id), `${path}: unknown guide page ${id}`).toBe(true);
    }
  }
});
