import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import type { TempoJson } from '@rn-tempo/contracts';

import { pathExists } from './fs-utils.ts';

type Project = Pick<TempoJson, 'app' | 'envs'>;

/** The envs of the template. Its own code mentions these names, so its types always include them (`AppEnv` in parseEnv.ts). */
export const BUILT_IN_ENVS: readonly string[] = ['dev', 'staging', 'prod'];

/** `qa` becomes `Qa` (Gradle variant names, iOS configuration and scheme suffixes). */
export function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

type Entries = {
  /** Matches one entry line; group 1 is its key. */
  entry: RegExp;
  wanted: readonly { key: string; line: string }[];
  /** Keys that stay although no env has them. */
  keep?: readonly string[];
  /** Whether the last entry ends with a comma too. */
  trailingComma: boolean;
};

/** Keeps the lines of the wanted entries as they are, drops the others and appends the missing ones. Null when a line is not understood. */
function syncEntries(block: string, { entry, wanted, keep = [], trailingComma }: Entries): string | null {
  const isNote = (line: string) => /^\s*(?:(?:#|\/\/).*)?$/.test(line);
  const present = new Set<string>();
  const lines: string[] = [];
  for (const line of block.split('\n')) {
    const key = entry.exec(line)?.[1];
    if (key === undefined && !isNote(line)) return null;
    if (key !== undefined && !keep.includes(key) && !wanted.some((item) => item.key === key)) continue;
    if (key !== undefined) present.add(key);
    lines.push(line);
  }
  for (const { key, line } of wanted) if (!present.has(key)) lines.push(line);
  const last = lines.findLastIndex((line) => !isNote(line));
  return lines
    .map((line, index) => (isNote(line) ? line : line.replace(/,?((?:\s+(?:#|\/\/).*)?)$/, `${index === last && !trailingComma ? '' : ','}$1`)))
    .join('\n');
}

/** Replaces group 2 of `block` (between groups 1 and 3) with its synced entries. */
function syncBlock(text: string, block: RegExp, entries: Entries): string | null {
  const match = block.exec(text);
  if (!match) return null;
  const synced = syncEntries(match[2]!, entries);
  return synced === null ? null : text.replace(block, () => `${match[1]}${synced}${match[3]}`);
}

function syncParseEnv(text: string, { envs }: Project): string | null {
  const list = /APP_ENV: z\.enum\(\[[^\]]*\]\)/;
  return list.test(text) ? text.replace(list, `APP_ENV: z.enum([${envs.map((env) => `'${env.name}'`).join(', ')}])`) : null;
}

function syncDebugMenu(text: string, { envs }: Project): string | null {
  return syncBlock(text, /(const BUNDLE_SUFFIX: Record<typeof ENV\.APP_ENV, string> = \{\n)([\s\S]*?)(\n\};)/, {
    entry: /^ {2}(\w+): '[^']*',/,
    wanted: envs.map((env) => ({ key: env.name, line: `  ${env.name}: '${env.suffix}',` })),
    keep: BUILT_IN_ENVS,
    trailingComma: true,
  });
}

function syncPodfile(text: string, { envs }: Project): string | null {
  return syncBlock(text, /(^project '[^']+',\n)((?:[ \t]+\S.*\n)*[ \t]+\S.*)(\n)/m, {
    entry: /^\s+'Debug-(\w+)' => :debug, 'Release-\1' => :release/,
    wanted: envs.map(({ name }) => {
      const key = capitalize(name);
      return { key, line: `        'Debug-${key}' => :debug, 'Release-${key}' => :release` };
    }),
    trailingComma: false,
  });
}

function syncFastfile(text: string, { app, envs }: Project): string | null {
  return syncBlock(text, /(^ENVS = \{\n)([\s\S]*?)(\n\}\.freeze)/m, {
    entry: /^ {2}'(\w+)' => \{.*\}/,
    wanted: envs.map(({ name, suffix }) => ({
      key: name,
      line: `  '${name}' => { flavor: '${capitalize(name)}', bundle_id: '${app.bundleId}${suffix}' }`,
    })),
    trailingComma: false,
  });
}

function syncBuildWorkflow(text: string, { envs }: Project): string | null {
  const names = envs.map((env) => env.name);
  const input = /(^ {6}env:\n(?: {8}.*\n)*? {8}options: )\[[^\]\n]*\](\n {8}default: )(\S+)/m;
  if (!input.test(text)) return null;
  const custom = names.filter((name) => !BUILT_IN_ENVS.includes(name));
  return (
    text
      .replace(input, (_match, before: string, between: string, current: string) => {
        return `${before}[${names.join(', ')}]${between}${names.includes(current) ? current : names[0]}`;
      })
      // `prod ? X_PROD : X_STAGING` picks a secret. A custom env gets its own, or CI would build it with staging's settings.
      .replace(
        /(env\.APP_ENV == 'prod' && secrets\.(\w+)_PROD \|\| )(?:env\.APP_ENV == '\w+' && secrets\.\w+ \|\| )*(?=secrets\.\2_STAGING \}\})/g,
        (_match, prod: string, secret: string) =>
          prod + custom.map((name) => `env.APP_ENV == '${name}' && secrets.${secret}_${name.toUpperCase()} || `).join(''),
      )
  );
}

/** Every file that lists the env names, besides Gradle, Xcode and package.json (see env.ts). */
export const ENV_LISTS: readonly { file: string; sync: (text: string, project: Project) => string | null }[] = [
  { file: 'src/config/parseEnv.ts', sync: syncParseEnv },
  { file: 'src/features/debug/screens/DebugMenuScreen/DebugMenuScreen.tsx', sync: syncDebugMenu },
  { file: 'ios/Podfile', sync: syncPodfile },
  { file: 'fastlane/Fastfile', sync: syncFastfile },
  { file: '.github/workflows/build.yml', sync: syncBuildWorkflow },
];

/**
 * Makes those lists match `project.envs`. Running it again changes nothing. A file the project no longer
 * has is skipped; a list that was rewritten by hand is left alone, with a warning.
 */
export async function syncEnvLists(dir: string, project: Project, warn?: (message: string) => void): Promise<void> {
  for (const { file, sync } of ENV_LISTS) {
    const target = path.join(dir, file);
    if (!(await pathExists(target))) continue;
    const text = await readFile(target, 'utf8');
    const next = sync(text, project);
    if (next === null) warn?.(`Could not find the env list in ${file}. Make it match by hand: ${project.envs.map((env) => env.name).join(', ')}.`);
    else if (next !== text) await writeFile(target, next);
  }
}
