import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { pathExists } from './fs-utils.ts';

export type RegisterOptions = {
  projectDir: string;
  /** Stack name, e.g. `Home` (maps to `HomeStackParamList` and `createHomeScreens`). */
  stack: string;
  /** Route name, e.g. `Balance`. */
  routeName: string;
  /** Screen component, e.g. `BalanceScreen`. */
  component: string;
  /** Module the component is imported from, e.g. `@features/wallet`. */
  importFrom: string;
  /** Also add the screen to the stack navigator file. */
  navigator: boolean;
  /** Deep link path for the route (kebab-case, e.g. `balance-details`); needs `navigator`. */
  linkPath?: string;
  /** Compute and report the updates without writing anything. */
  dryRun?: boolean;
};

export type RegisterResult = { updated: string[]; notes: string[] };

const TYPES_FILE = 'src/navigation/types.ts';
const LINKING_FILE = 'src/navigation/linking.ts';
const NAVIGATION_DIR = 'src/navigation';

/** Index of the `}` that closes the `{` at `open`, ignoring braces in strings and comments. */
function matchingBrace(text: string, open: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = open; i < text.length; i += 1) {
    const char = text.charAt(i);
    const next = text.charAt(i + 1);
    if (quote !== null) {
      if (char === '\\') i += 1;
      else if (char === quote) quote = null;
    } else if (char === '/' && next === '/') {
      const end = text.indexOf('\n', i);
      if (end === -1) return -1;
      i = end;
    } else if (char === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end === -1) return -1;
      i = end + 1;
    } else if (char === "'" || char === '"' || char === '`') {
      quote = char;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

type Block = { open: number; close: number; indent: string };

/** Locates the `{ ... }` that follows `anchor` in `text`. */
function findBlock(text: string, anchor: RegExp): Block | null {
  const match = anchor.exec(text);
  if (!match) return null;
  const open = match.index + match[0].length - 1;
  const close = matchingBrace(text, open);
  if (close === -1) return null;
  const lineStart = text.lastIndexOf('\n', match.index) + 1;
  return { open, close, indent: /^\s*/.exec(text.slice(lineStart))?.[0] ?? '' };
}

/** Inserts `line` as the last entry of the block, one indent level deeper than the block. */
function insertInBlock(text: string, block: Block, entry: string): string {
  const before = text.slice(0, block.close).replace(/[ \t]*$/, '');
  return `${before}${block.indent}  ${entry}\n${block.indent}${text.slice(block.close)}`;
}

function hasKey(text: string, block: Block, name: string): boolean {
  return new RegExp(`^\\s*${name}\\s*:`, 'm').test(text.slice(block.open, block.close));
}

function addRouteToTypes(text: string, stack: string, routeName: string): { text: string; changed: boolean } | null {
  const block = findBlock(text, new RegExp(`export type ${stack}StackParamList\\s*=\\s*\\{`));
  if (!block) return null;
  if (hasKey(text, block, routeName)) return { text, changed: false };
  return { text: insertInBlock(text, block, `${routeName}: undefined;`), changed: true };
}

const ALIAS_SOURCE = /^@(?:features|shared|services|theme|locales|test-utils|app|navigation)\//;

type ImportStatement = { start: number; end: number; source: string };

/** The import statements at the top of a file, also those over several lines or with a comment after them. */
function importStatements(lines: readonly string[]): ImportStatement[] {
  const statements: ImportStatement[] = [];
  let start = -1;
  for (const [index, line] of lines.entries()) {
    if (start === -1 && line.startsWith('import ')) start = index;
    const source = /(?:from|^import) '([^']+)';/.exec(line)?.[1];
    if (start === -1 || source === undefined) continue;
    statements.push({ start, end: index, source });
    start = -1;
  }
  return statements;
}

/** Adds `{ name }` from `source`: merged into an existing import, or in alphabetical order among the alias imports. */
function addImport(text: string, name: string, source: string): string {
  const lines = text.split('\n');
  const statements = importStatements(lines);
  const existing = statements.find((statement) => statement.source === source && lines[statement.start]!.startsWith('import {'));
  if (existing) {
    const { start, end } = existing;
    if (new RegExp(`\\b${name}\\b`).test(lines.slice(start, end + 1).join('\n'))) return text;
    if (start === end) {
      lines[start] = lines[start]!.replace(/\{(.*)\}/, (_match, names: string) => {
        const all = [...names.split(',').map((item) => item.trim()), name].filter(Boolean);
        return `{ ${all.sort().join(', ')} }`;
      });
    } else lines.splice(end, 0, `  ${name},`);
    return lines.join('\n');
  }
  const line = `import { ${name} } from '${source}';`;
  const aliases = statements.filter((statement) => ALIAS_SOURCE.test(statement.source));
  if (aliases.length > 0) {
    const next = aliases.find((statement) => statement.source.toLowerCase() > source.toLowerCase());
    let at = next ? next.start : aliases.at(-1)!.end + 1;
    // Outside a module's marked block, or removing that module would remove this import too.
    if (next && /@tempo-feature:[\w-]+:start/.test(lines[at - 1] ?? '')) at -= 1;
    if (!next && /@tempo-feature:[\w-]+:end/.test(lines[at] ?? '')) at += 1;
    lines.splice(at, 0, line);
    return lines.join('\n');
  }
  const relative = statements.find((statement) => statement.source.startsWith('.'));
  if (relative) {
    lines.splice(relative.start, 0, line, '');
    return lines.join('\n');
  }
  const last = statements.at(-1);
  lines.splice(last ? last.end + 1 : 0, 0, ...(last ? ['', line] : [line, '']));
  return lines.join('\n');
}

/** The navigator entry; wrapped over several lines when it would pass the 100 column print width. */
function screenEntry(block: Block, routeName: string, component: string, withLinking: boolean): string {
  if (!withLinking) return `${routeName}: { screen: ${component} },`;
  const oneLine = `${routeName}: { screen: ${component}, linking: LINK_PATHS.${routeName} },`;
  if (block.indent.length + 2 + oneLine.length <= 100) return oneLine;
  const inner = `${block.indent}    `;
  return `${routeName}: {\n${inner}screen: ${component},\n${inner}linking: LINK_PATHS.${routeName},\n${block.indent}  },`;
}

/**
 * Where a screen can go, the best place first: the list of screens above the tabs, which have no
 * tab bar, or else the navigator itself (`Auth`, and projects from before that list existed).
 */
const PLACES = ['Screens', 'Stack|Navigator'] as const;

function addScreenToNavigator(
  text: string,
  options: RegisterOptions,
  place: (typeof PLACES)[number],
  withLinking: boolean,
): { text: string; changed: boolean } | null {
  const { stack, routeName, component, importFrom } = options;
  const fn = new RegExp(`function create${stack}(?:${place})\\s*\\([^)]*\\)[^{]*\\{`);
  const fnMatch = fn.exec(text);
  if (!fnMatch) return null;
  const rest = text.slice(fnMatch.index);
  const screens = findBlock(rest, /screens\s*:\s*\{/);
  if (!screens) return null;
  const offset = fnMatch.index;
  const block: Block = { open: screens.open + offset, close: screens.close + offset, indent: screens.indent };
  if (hasKey(text, block, routeName)) return { text, changed: false };
  const withEntry = insertInBlock(text, block, screenEntry(block, routeName, component, withLinking));
  const withScreen = addImport(withEntry, component, importFrom);
  return { text: withLinking ? addImport(withScreen, 'LINK_PATHS', './linking') : withScreen, changed: true };
}

type LinkResult = { text: string; changed: boolean; conflict?: string };

/** Adds `Route: 'path'` to the `LINK_PATHS` map of `linking.ts`; null when the map is not found. */
function addLinkPath(text: string, routeName: string, linkPath: string): LinkResult | null {
  const block = findBlock(text, /export const LINK_PATHS\s*=\s*\{/);
  if (!block) return null;
  if (hasKey(text, block, routeName)) return { text, changed: false };
  const used = new RegExp(`:\\s*'${linkPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`).test(text.slice(block.open, block.close));
  if (used) return { text, changed: false, conflict: `Deep link path "${linkPath}" is already used in ${LINKING_FILE}` };
  return { text: insertInBlock(text, block, `${routeName}: '${linkPath}',`), changed: true };
}

async function navigatorFiles(projectDir: string): Promise<string[]> {
  const dir = path.join(projectDir, NAVIGATION_DIR);
  if (!(await pathExists(dir))) return [];
  const names = await readdir(dir);
  return names.filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== 'types.ts').sort();
}

/**
 * Adds a route to the stack's ParamList in `src/navigation/types.ts` and, with `navigator`, to the
 * stack navigator. Idempotent; an unrecognised structure produces a note instead of an error.
 */
export async function registerRoute(options: RegisterOptions): Promise<RegisterResult> {
  const { projectDir, stack, routeName, component, importFrom } = options;
  const save = async (rel: string, text: string) => {
    if (options.dryRun !== true) await writeFile(path.join(projectDir, rel), text);
  };
  const updated: string[] = [];
  const notes: string[] = [];
  const manualHint = `Add "${routeName}: undefined;" to ${stack}StackParamList in ${TYPES_FILE}`;

  const typesPath = path.join(projectDir, TYPES_FILE);
  if (await pathExists(typesPath)) {
    const result = addRouteToTypes(await readFile(typesPath, 'utf8'), stack, routeName);
    if (result === null) {
      notes.push(`Could not find ${stack}StackParamList in ${TYPES_FILE}. ${manualHint}`);
    } else if (result.changed) {
      await save(TYPES_FILE, result.text);
      updated.push(TYPES_FILE);
    }
  } else {
    notes.push(`${TYPES_FILE} not found. ${manualHint}`);
  }

  const manualNavigator = `Add "${routeName}: { screen: ${component} }" to the ${stack} stack navigator (import from ${importFrom})`;
  if (!options.navigator) {
    notes.push(`${manualNavigator}, or re-run with --register`);
    return { updated, notes };
  }

  // Deep link first: the navigator entry only references LINK_PATHS when the path was registered.
  let linked = false;
  let linkingText: string | null = null;
  let linkNote: string | null = null;
  if (options.linkPath !== undefined) {
    const manualLink = `Add "${routeName}: '${options.linkPath}'" to LINK_PATHS in ${LINKING_FILE} and set linking: LINK_PATHS.${routeName} on the route`;
    const linkingPath = path.join(projectDir, LINKING_FILE);
    const result = (await pathExists(linkingPath)) ? addLinkPath(await readFile(linkingPath, 'utf8'), routeName, options.linkPath) : null;
    if (result === null) {
      linkNote = `Could not find LINK_PATHS in ${LINKING_FILE}, so no deep link was added. ${manualLink}`;
    } else if (result.conflict !== undefined) {
      linkNote = `${result.conflict}, so no deep link was added. ${manualLink}`;
    } else {
      linked = true;
      if (result.changed) linkingText = result.text;
    }
  }

  const files = await navigatorFiles(projectDir);
  for (const { place, name } of PLACES.flatMap((place) => files.map((name) => ({ place, name })))) {
    const rel = `${NAVIGATION_DIR}/${name}`;
    const file = path.join(projectDir, rel);
    const result = addScreenToNavigator(await readFile(file, 'utf8'), options, place, linked);
    if (result === null) continue;
    if (result.changed) {
      await save(rel, result.text);
      updated.push(rel);
    }
    if (linkNote !== null) notes.push(linkNote);
    if (linkingText !== null && result.changed) {
      await save(LINKING_FILE, linkingText);
      updated.push(LINKING_FILE);
    }
    return { updated, notes };
  }
  notes.push(`Could not find the ${stack} stack navigator in ${NAVIGATION_DIR}. ${manualNavigator}`);
  return { updated, notes };
}

const RESOURCES_FILE = 'src/services/i18n/resources.ts';

/** Languages `resources.ts` already registers (en first), so every shipped language gets the new namespace. */
export function localeLanguages(resourcesText: string): string[] {
  const found = new Set<string>(['en']);
  for (const match of resourcesText.matchAll(/^import ([a-z]{2,3})[A-Z]\w* from '@locales\/\1\//gm)) {
    if (match[1] !== undefined) found.add(match[1]);
  }
  return [...found];
}

/** Languages a project ships, read from its `resources.ts`; en and ar when that file is missing. */
export async function readLocaleLanguages(projectDir: string): Promise<string[]> {
  const file = path.join(projectDir, RESOURCES_FILE);
  if (!(await pathExists(file))) return ['en', 'ar'];
  return localeLanguages(await readFile(file, 'utf8'));
}

/**
 * Registers a feature's locale files as an i18n namespace in `resources.ts` so `t()` keys are typed.
 * The imports stay in alphabetical order, as `import-x/order` wants.
 * Idempotent; returns a note instead of failing when the file is not in the expected shape.
 */
export async function registerNamespace(projectDir: string, namespace: string, pascal: string, dryRun = false): Promise<RegisterResult> {
  const file = path.join(projectDir, RESOURCES_FILE);
  const manual = `Register the "${namespace}" i18n namespace in ${RESOURCES_FILE}`;
  if (!(await pathExists(file))) return { updated: [], notes: [`${RESOURCES_FILE} not found. ${manual}`] };
  let text = await readFile(file, 'utf8');
  const importLine = (lang: string) => `import ${lang}${pascal} from '@locales/${lang}/${namespace}.json';`;
  if (text.includes(importLine('en'))) return { updated: [], notes: [] };
  for (const lang of localeLanguages(text)) {
    const source = `@locales/${lang}/${namespace}.json`;
    const locales = importStatements(text.split('\n')).filter((statement) => statement.source.startsWith(`@locales/${lang}/`));
    const last = locales.at(-1);
    const block = findBlock(text, new RegExp(`^  ${lang}:\\s*\\{`, 'm'));
    if (!last || !block) return { updated: [], notes: [`Could not update ${RESOURCES_FILE}. ${manual}`] };
    text = insertInBlock(text, block, `${/^[A-Za-z_]\w*$/.test(namespace) ? namespace : `'${namespace}'`}: ${lang}${pascal},`);
    const next = locales.find((statement) => statement.source > source);
    const withImport = text.split('\n');
    withImport.splice(next ? next.start : last.end + 1, 0, importLine(lang));
    text = withImport.join('\n');
  }
  if (!dryRun) await writeFile(file, text);
  return { updated: [RESOURCES_FILE], notes: [] };
}
