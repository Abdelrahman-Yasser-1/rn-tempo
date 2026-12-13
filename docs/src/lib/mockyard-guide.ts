/**
 * The Mockyard section of the docs site (T17.J8). Its pages are the app's own guide files in
 * `apps/local-backend/guide/*.md`, read in place, so the app, the site, MCP and llms.txt share one source.
 * This file holds the plain logic (front matter check, section order) so tests can run it without Fumadocs.
 */

/** Where the guide lives, relative to `docs/`. It moves with the app in phase L. */
export const guideDir = '../apps/local-backend/guide';
/** The section's folder in the page tree, and so its URL: `/docs/mockyard/<page id>`. */
export const guideSection = 'mockyard';
/** Quick start pages (T17.J7) are named `quickstart-<framework>` and listed first. */
export const quickStartPrefix = 'quickstart-';

export const guideLevels = ['basics', 'testing', 'observe', 'advanced'] as const;
export type GuideLevel = (typeof guideLevels)[number];

const levelTitles: Record<GuideLevel, string> = {
  basics: 'Basics',
  testing: 'Testing',
  observe: 'Observe and simulate',
  advanced: 'Advanced',
};

export type GuideFrontmatter = {
  title: string;
  /** The guide's `summary`, used as the page description on the site. */
  description: string;
  summary: string;
  screen: string[];
  keywords: string[];
  level: GuideLevel;
  questions: string[];
  /** Guide pages never use the docs site's full-width layout; typed so pages of both collections render alike. */
  full?: undefined;
};

type Issue = { message: string; path?: PropertyKey[] };
type Result = { value: GuideFrontmatter } | { issues: Issue[] };

const isLevel = (value: unknown): value is GuideLevel => guideLevels.some((level) => level === value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const isTextList = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);

/**
 * Checks a guide page's front matter and maps `summary` to `description` for Fumadocs.
 * The app's own parser (`app/src/guide/parser.ts`) stays the strict check: it fails on unknown fields and
 * unknown screens. The site only needs the fields it shows, so a new field added there cannot break the build.
 */
export function parseGuideFrontmatter(input: unknown): Result {
  if (typeof input !== 'object' || input === null) return { issues: [{ message: 'Front matter is missing' }] };
  const data = input as Record<string, unknown>;
  const issues: Issue[] = [];
  const need = (key: string, ok: boolean, message: string) => {
    if (!ok) issues.push({ message, path: [key] });
  };
  need('title', isText(data.title), 'title must be a non-empty string');
  need('summary', isText(data.summary), 'summary must be a non-empty string');
  need('screen', isTextList(data.screen) && data.screen.length > 0, 'screen must be a non-empty list');
  need('keywords', isTextList(data.keywords), 'keywords must be a list of strings');
  need('level', isLevel(data.level), `level must be one of ${guideLevels.join(', ')}`);
  need('questions', data.questions === undefined || isTextList(data.questions), 'questions must be a list of strings');
  if (issues.length > 0) return { issues };
  const summary = data.summary as string;
  return {
    value: {
      title: data.title as string,
      description: summary,
      summary,
      screen: data.screen as string[],
      keywords: data.keywords as string[],
      level: data.level as GuideLevel,
      questions: (data.questions as string[] | undefined) ?? [],
    },
  };
}

/** A Standard Schema (what Fumadocs collections accept) around `parseGuideFrontmatter`, without a schema library. */
export const guideFrontmatterSchema = {
  '~standard': {
    version: 1 as const,
    vendor: 'mockyard-guide',
    validate: parseGuideFrontmatter,
  },
} as {
  readonly '~standard': {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => Result;
    readonly types?: { readonly input: unknown; readonly output: GuideFrontmatter };
  };
};

export type GuideEntry = { id: string; level: GuideLevel };

/**
 * The section's page order: the overview, the quick starts, then one group per level.
 * Within a group, pages keep filename order, as the app's index does.
 * Each id is a file name without `.md`; `---Title---` is a Fumadocs separator.
 */
export function guideSectionPages(entries: readonly GuideEntry[]): string[] {
  const sorted = [...entries].sort((a, b) => a.id.localeCompare(b.id));
  const quickStarts = sorted.filter((entry) => entry.id.startsWith(quickStartPrefix));
  const rest = sorted.filter((entry) => !entry.id.startsWith(quickStartPrefix));
  const pages = ['index'];
  if (quickStarts.length > 0) pages.push('---Quick starts---', ...quickStarts.map((entry) => entry.id));
  for (const level of guideLevels) {
    const group = rest.filter((entry) => entry.level === level);
    if (group.length > 0) pages.push(`---${levelTitles[level]}---`, ...group.map((entry) => entry.id));
  }
  return pages;
}

/** The page id of a guide file path such as `connect.md` or `mockyard/connect.md`. */
export function guidePageId(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  return name.replace(/\.mdx?$/, '');
}

/** The guide's `# Heading` sits under the page title on the site, so it becomes a section heading there. */
export function remarkGuideHeadings() {
  return (tree: { children?: { type: string; depth?: number }[] }) => {
    for (const node of tree.children ?? []) {
      if (node.type === 'heading' && node.depth === 1) node.depth = 2;
    }
  };
}
