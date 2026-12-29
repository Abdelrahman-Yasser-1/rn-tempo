import { getRepoRoot, readRepoCode } from './regions';

/** Lines of the template that belong together: to a module, or, with `null`, to every project. */
export type CodePart = Readonly<{
  module: string | null;
  lines: readonly string[];
}>;

const START = /^\s*\/\/ @tempo-feature:([\w-]+):start$/;
const LINE = /^(.*\S)\s*\/\/ @tempo-feature:([\w-]+)$/;

/** Splits code at the comments that mark the lines of a module. The comments themselves are left out. */
export function splitModules(code: string): CodePart[] {
  const parts: { module: string | null; lines: string[] }[] = [];
  let open: string | null = null;

  const add = (module: string | null, line: string) => {
    const last = parts.at(-1);
    if (last?.module === module) last.lines.push(line);
    else parts.push({ module, lines: [line] });
  };

  for (const line of code.split('\n')) {
    const start = START.exec(line)?.[1];
    const single = LINE.exec(line);
    if (start !== undefined) open = start;
    else if (open !== null && line.trim() === `// @tempo-feature:${open}:end`) open = null;
    else if (single?.[1] !== undefined && single[2] !== undefined) add(single[2], single[1]);
    else add(open, line);
  }

  if (open !== null) throw new Error(`The marker of the module "${open}" is never closed.`);
  return parts;
}

const FILE = 'template/src/navigation/screensAboveTabs.ts';

/** The screens behind Settings, read from the template when the site is built, so the first page cannot be out of date. */
export function settingsScreens(): CodePart[] {
  const code = readRepoCode(FILE, undefined, getRepoRoot());
  const screens =
    /function createSettingsScreens\(\) \{[\s\S]*?\n {4}screens: \{\n([\s\S]*?)\n {4}\},\n/.exec(
      code,
    )?.[1];
  if (screens === undefined)
    throw new Error(`The screens of createSettingsScreens are not in ${FILE}.`);
  return splitModules(screens.replace(/^ {6}/gm, ''));
}
