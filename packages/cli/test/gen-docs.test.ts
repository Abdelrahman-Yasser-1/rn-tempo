import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { defineCommand } from 'citty';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { END, escapeCell, renderCommand, renderIndex, replaceBlock, START, syncPages } from '../scripts/gen-docs.mjs';
import { makeTempDir } from './helpers.ts';

const SCRIPT = fileURLToPath(new URL('../scripts/gen-docs.mjs', import.meta.url));

const shared = {
  yes: { type: 'boolean', alias: 'y', description: 'Skip prompts' },
  json: { type: 'boolean', description: 'Machine output' },
  cwd: { type: 'string', description: 'Folder' },
} as const;

const create = defineCommand({ meta: { name: 'create-tempo-app', description: 'Create an app' }, args: { ...shared } });
const wash = defineCommand({
  meta: { name: 'wash', description: 'Wash things' },
  args: {
    ...shared,
    hot: { type: 'boolean', description: 'Use hot water' },
    item: { type: 'positional', description: '<kind>.<name> | {raw}', required: true },
    place: { type: 'positional', description: 'Where', required: false },
    soap: { type: 'string', description: 'Brand' },
  },
});
const group = defineCommand({
  meta: { name: 'group', description: 'A group' },
  subCommands: { one: defineCommand({ meta: { name: 'one', description: 'The first' }, args: { ...shared } }) },
});
const commands = [create, wash, group] as Parameters<typeof syncPages>[0]['commands'];

describe('gen-docs rendering', () => {
  it('escapes what MDX and tables would parse, and leaves inline code readable', () => {
    expect(escapeCell('<a>.{b} | c')).toBe('\\<a>.\\{b} \\| c');
    expect(escapeCell('run `x <y> | z`')).toBe('run `x <y> \\| z`');
  });

  it('lists positional arguments first, then the options, without the shared ones', () => {
    const block = renderCommand(commands[1]!);
    expect(block).toContain('tempo wash <item> [place] [options]');
    expect(block.split('\n').filter((line) => line.startsWith('| `'))).toEqual([
      '| `<item>` | \\<kind>.\\<name> \\| \\{raw} |',
      '| `[place]` | Where |',
      '| `--hot` | Use hot water |',
      '| `--soap <value>` | Brand |',
    ]);
  });

  it('gives each subcommand a section, and skips the table when it has no options of its own', () => {
    const block = renderCommand(commands[2]!);
    expect(block).toContain('### tempo group one\n\nThe first.\n\n```sh\ntempo group one [options]\n```');
    expect(block).not.toContain('| Argument');
  });

  it('lists every command and the shared options on the index page', () => {
    const block = renderIndex(commands);
    expect(block).toContain('| [`create-tempo-app`](/docs/cli/create-tempo-app) | Create an app |');
    expect(block).toContain('| [`tempo wash`](/docs/cli/wash) | Wash things |');
    expect(block).toContain('| `-y, --yes` | Skip prompts |');
  });

  it('refuses an argument without a description', () => {
    const silent = defineCommand({ meta: { name: 'silent', description: 'x' }, args: { odd: { type: 'boolean' } } });
    expect(() => renderCommand(silent as (typeof commands)[number])).toThrow('"odd" has no description');
  });
});

describe('gen-docs pages', () => {
  let dir: string;
  let cleanup: () => Promise<void>;
  const page = (name: string) => path.join(dir, `${name}.mdx`);
  const before = `---\ntitle: X\n---\n\nIntro  with  odd spacing \n\n${START}`;
  const after = `${END}\n\n## Notes\n\nBy hand.`;
  beforeEach(async () => {
    ({ dir, cleanup } = await makeTempDir('tempo-gen-docs'));
    for (const name of ['index', 'create-tempo-app', 'wash', 'group']) await writeFile(page(name), `${before}\nold\n${after}`);
  });
  afterEach(async () => cleanup());

  it('replaces the block only, and a second run changes nothing', async () => {
    expect(syncPages({ commands, docsDir: dir })).toEqual(['index.mdx', 'create-tempo-app.mdx', 'wash.mdx', 'group.mdx']);
    const text = await readFile(page('wash'), 'utf8');
    expect(text).toBe(`${before}\n${renderCommand(commands[1]!)}\n${after}`);
    expect(syncPages({ commands, docsDir: dir })).toEqual([]);
  });

  it('with check reports the stale pages and writes nothing', async () => {
    syncPages({ commands, docsDir: dir });
    const stale = `${before}\nold\n${after}`;
    await writeFile(page('wash'), stale);
    expect(syncPages({ commands, docsDir: dir, check: true })).toEqual(['wash.mdx']);
    expect(await readFile(page('wash'), 'utf8')).toBe(stale);
  });

  it('writes nothing when a page has no markers, a command has no page, or a page has no command', async () => {
    const old = await readFile(page('index'), 'utf8');
    await writeFile(page('group'), 'no markers');
    expect(() => syncPages({ commands, docsDir: dir })).toThrow('group.mdx needs exactly one');
    expect(() => syncPages({ commands: commands.slice(0, 2), docsDir: dir })).not.toThrow();
    await writeFile(page('index'), old);
    await writeFile(page('gone'), `${before}\n${after}`);
    expect(() => syncPages({ commands: commands.slice(0, 2), docsDir: dir })).toThrow('gone.mdx has a generated block');
    const extra = defineCommand({ meta: { name: 'extra', description: 'x' } }) as (typeof commands)[number];
    await writeFile(page('gone'), 'by hand');
    expect(() => syncPages({ commands: [...commands.slice(0, 2), extra], docsDir: dir })).toThrow('extra.mdx is missing');
    expect(await readFile(page('index'), 'utf8')).toBe(old);
  });

  it('refuses two blocks or markers in the wrong order', () => {
    expect(() => replaceBlock(`${START}${END}${START}${END}`, 'x', 'a.mdx')).toThrow('a.mdx needs exactly one');
    expect(() => replaceBlock(`${END}${START}`, 'x', 'a.mdx')).toThrow('a.mdx needs exactly one');
  });
});

it('the committed CLI pages match the CLI source (fix: yarn workspace create-tempo-app docs:gen)', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [SCRIPT, '--check']);
  expect(stdout).toContain('CLI docs are up to date');
});
