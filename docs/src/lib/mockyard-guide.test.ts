import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  guideDir,
  guideLevels,
  guidePageId,
  guideSectionPages,
  parseGuideFrontmatter,
  remarkGuideHeadings,
  type GuideEntry,
} from './mockyard-guide';

const valid = {
  title: 'Connect',
  summary: 'Point your app at the backend.',
  screen: ['connect'],
  keywords: ['address'],
  level: 'basics',
};

describe('parseGuideFrontmatter', () => {
  it('AC-1: maps the summary to the page description and defaults questions', () => {
    expect(parseGuideFrontmatter(valid)).toEqual({
      value: { ...valid, description: valid.summary, questions: [] },
    });
  });

  it('AC-1: keeps questions and ignores fields the app adds later', () => {
    const result = parseGuideFrontmatter({ ...valid, questions: ['How do I connect?'], future: 'x' });
    expect(result).toMatchObject({ value: { questions: ['How do I connect?'] } });
    expect(result).not.toHaveProperty('value.future');
  });

  it('AC-1: rejects a missing summary, an empty screen list and an unknown level', () => {
    const result = parseGuideFrontmatter({ ...valid, summary: ' ', screen: [], level: 'expert' });
    expect(result).toHaveProperty('issues');
    if (!('issues' in result)) return;
    expect(result.issues.map((issue) => issue.path?.[0])).toEqual(['summary', 'screen', 'level']);
  });

  it('AC-1: rejects input that is not an object', () => {
    expect(parseGuideFrontmatter(undefined)).toHaveProperty('issues');
  });
});

describe('guideSectionPages', () => {
  it('AC-2: lists the overview, then quick starts, then each level in order with its title', () => {
    const entries: GuideEntry[] = [
      { id: 'traffic', level: 'observe' },
      { id: 'quickstart-flutter', level: 'basics' },
      { id: 'connect', level: 'basics' },
      { id: 'ai-agents', level: 'advanced' },
      { id: 'home', level: 'basics' },
    ];
    expect(guideSectionPages(entries)).toEqual([
      'index',
      '---Quick starts---',
      'quickstart-flutter',
      '---Basics---',
      'connect',
      'home',
      '---Observe and simulate---',
      'traffic',
      '---Advanced---',
      'ai-agents',
    ]);
  });

  it('AC-2: leaves out groups with no pages', () => {
    expect(guideSectionPages([{ id: 'requests', level: 'testing' }])).toEqual(['index', '---Testing---', 'requests']);
  });
});

describe('the guide folder', () => {
  // Runs from docs/, like the site build.
  const dir = join(process.cwd(), guideDir);
  const files = readdirSync(dir).filter((name) => name.endsWith('.md'));

  it('AC-3: every guide page lands in the section exactly once', () => {
    const entries = files.map((name) => {
      const level = /^level:\s*(\S+)/m.exec(readFileSync(join(dir, name), 'utf8'))?.[1];
      expect(guideLevels).toContain(level);
      return { id: guidePageId(name), level } as GuideEntry;
    });
    const pages = guideSectionPages(entries).filter((page) => page !== 'index' && !page.startsWith('---'));
    expect(pages.sort()).toEqual(files.map(guidePageId).sort());
  });

  it('AC-3: no guide page is named index, which the section overview uses', () => {
    expect(files).not.toContain('index.md');
  });
});

describe('remarkGuideHeadings', () => {
  it('AC-4: turns the top-level heading into a section heading and leaves the rest', () => {
    const tree = {
      children: [
        { type: 'heading', depth: 1 },
        { type: 'paragraph' },
        { type: 'heading', depth: 2 },
      ],
    };
    remarkGuideHeadings()(tree);
    expect(tree.children.map((node) => node.depth)).toEqual([2, undefined, 2]);
  });
});

describe('guidePageId', () => {
  it('AC-2: strips the folder and the extension', () => {
    expect(guidePageId('mockyard/connect.md')).toBe('connect');
    expect(guidePageId('home.md')).toBe('home');
  });
});
