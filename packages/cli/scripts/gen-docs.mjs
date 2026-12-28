// Writes the usage and options tables of docs/content/docs/cli/*.mdx from the citty command definitions in
// src/commands. Only the text between `{/* gen:start */}` and `{/* gen:end */}` is replaced.
// Usage: `node scripts/gen-docs.mjs [--check]`. With --check nothing is written and a stale page exits 1.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COMMANDS_DIR = path.join(packageDir, 'src/commands');
const DOCS_DIR = path.resolve(packageDir, '../../docs/content/docs/cli');

export const START = '{/* gen:start */}';
export const END = '{/* gen:end */}';
/** Options every command accepts. They are listed once, on the index page. */
const SHARED = ['yes', 'json', 'cwd'];
const CREATE = 'create-app';
const NOTE = '{/* Generated from the CLI source by `yarn workspace @rn-tempo/create-app docs:gen`. Do not edit. */}';

/** Escapes what MDX and Markdown tables would read as syntax. Inline code only needs its pipes escaped. */
export function escapeCell(text) {
  return text
    .split(/(`[^`]*`)/)
    .map((part) => (part.startsWith('`') ? part : part.replace(/[\\<{]/g, '\\$&')).replaceAll('|', '\\|'))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** How one citty argument is typed on the command line. */
function argumentLabel(name, arg) {
  if (arg.type === 'positional') return arg.required === false ? `[${name}]` : `<${name}>`;
  const aliases = [arg.alias ?? []].flat().map((alias) => `-${alias}`);
  const value = arg.type === 'boolean' ? '' : ` <${arg.valueHint ?? 'value'}>`;
  return `${[...aliases, `--${name}`].join(', ')}${value}`;
}

function argumentsTable(args) {
  const rows = args.map(([name, arg]) => {
    if (!arg.description) throw new Error(`The CLI argument "${name}" has no description`);
    return `| \`${argumentLabel(name, arg)}\` | ${escapeCell(arg.description)} |`;
  });
  return ['| Argument or option | What it does |', '| --- | --- |', ...rows].join('\n');
}

/** The usage line and table of one runnable command. */
function renderUsage(program, command) {
  const own = Object.entries(command.args ?? {}).filter(([name]) => !SHARED.includes(name));
  const positionals = own.filter(([, arg]) => arg.type === 'positional');
  const usage = [program, ...positionals.map(([name, arg]) => argumentLabel(name, arg)), '[options]'].join(' ');
  const parts = [`\`\`\`sh\n${usage}\n\`\`\``];
  // Positional arguments first: they come first on the command line.
  if (own.length > 0) parts.push(argumentsTable([...positionals, ...own.filter(([, arg]) => arg.type !== 'positional')]));
  return parts;
}

const programOf = (command) => (command.meta.name === CREATE ? `@rn-tempo/${CREATE}` : `tempo ${command.meta.name}`);

/** The generated block of a command page: one table, or one section per subcommand. */
export function renderCommand(command) {
  const program = programOf(command);
  const subCommands = Object.entries(command.subCommands ?? {});
  const body =
    subCommands.length === 0
      ? renderUsage(program, command)
      : subCommands.flatMap(([name, sub]) => [
          `### ${program} ${name}`,
          `${escapeCell(sub.meta.description)}.`,
          ...renderUsage(`${program} ${name}`, sub),
        ]);
  const subject = subCommands.length === 0 ? 'It also accepts' : 'Every command above also accepts';
  return [NOTE, ...body, `${subject} the [shared options](/docs/cli#shared-options).`].join('\n\n');
}

/** The generated block of the index page: every command, then the shared options. */
export function renderIndex(commands) {
  const rows = commands.map((command) => {
    const { name, description } = command.meta;
    return `| [\`${programOf(command)}\`](/docs/cli/${name}) | ${escapeCell(description)} |`;
  });
  const shared = Object.entries((commands.find((command) => command.meta.name === CREATE) ?? commands[0]).args).filter(([name]) => SHARED.includes(name));
  return [
    NOTE,
    ['| Command | What it does |', '| --- | --- |', ...rows].join('\n'),
    '## Shared options',
    'Every command accepts these.',
    argumentsTable(shared),
  ].join('\n\n');
}

/** Replaces the text between the markers and leaves every other character alone. */
export function replaceBlock(text, block, page) {
  const start = text.indexOf(START);
  const end = text.indexOf(END);
  if (start === -1 || end < start || text.indexOf(START, start + 1) !== -1 || text.indexOf(END, end + 1) !== -1) {
    throw new Error(`${page} needs exactly one ${START} followed by one ${END}`);
  }
  return `${text.slice(0, start + START.length)}\n${block}\n${text.slice(end)}`;
}

/** Updates (or with `check` only compares) the pages in `docsDir`. Returns the names of the stale pages. */
export function syncPages({ commands, docsDir, check = false }) {
  const blocks = new Map([['index.mdx', renderIndex(commands)]]);
  for (const command of commands) blocks.set(`${command.meta.name}.mdx`, renderCommand(command));

  for (const page of readdirSync(docsDir).filter((file) => file.endsWith('.mdx') && !blocks.has(file))) {
    if (readFileSync(path.join(docsDir, page), 'utf8').includes(START)) throw new Error(`${page} has a generated block, but no command has that name`);
  }
  // Render every page before writing the first one, so an error leaves the folder untouched.
  const changes = [];
  for (const [page, block] of blocks) {
    const file = path.join(docsDir, page);
    if (!existsSync(file)) throw new Error(`${page} is missing: every CLI command needs a page in ${docsDir}`);
    const before = readFileSync(file, 'utf8');
    const after = replaceBlock(before, block, page);
    if (after !== before) changes.push({ page, file, after });
  }
  if (!check) for (const { file, after } of changes) writeFileSync(file, after);
  return changes.map(({ page }) => page);
}

/**
 * Imports every command. Node strips types but rejects TypeScript syntax that emits code (parameter
 * properties, for example), so the CLI source goes through the TypeScript compiler instead.
 */
async function loadCommands() {
  const { default: ts } = await import('typescript');
  const source = pathToFileURL(path.join(packageDir, 'src') + path.sep).href;
  const hooks = registerHooks({
    load(url, context, nextLoad) {
      if (!url.startsWith(source) || !url.endsWith('.ts')) return nextLoad(url, context);
      const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
        fileName: fileURLToPath(url),
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023, verbatimModuleSyntax: true },
      });
      return { format: 'module', source: outputText, shortCircuit: true };
    },
  });
  try {
    const files = readdirSync(COMMANDS_DIR).filter((file) => file.endsWith('.ts')).sort();
    const modules = await Promise.all(files.map((file) => import(pathToFileURL(path.join(COMMANDS_DIR, file)).href)));
    const byName = (a, b) => a.meta.name.localeCompare(b.meta.name);
    const commands = modules.map((module) => module.default).sort(byName);
    // The command that creates the project comes before the ones that manage it.
    return [...commands.filter((command) => command.meta.name === CREATE), ...commands.filter((command) => command.meta.name !== CREATE)];
  } finally {
    hooks.deregister();
  }
}

async function main(argv) {
  const unknown = argv.filter((arg) => arg !== '--check');
  if (unknown.length > 0) throw new Error(`Unknown argument: ${unknown.join(' ')}. Usage: gen-docs.mjs [--check]`);
  const check = argv.includes('--check');
  const stale = syncPages({ commands: await loadCommands(), docsDir: DOCS_DIR, check });
  if (check && stale.length > 0) {
    console.error(`Out of date: ${stale.join(', ')}. Run: yarn workspace @rn-tempo/create-app docs:gen`);
    process.exitCode = 1;
    return;
  }
  console.log(stale.length === 0 ? 'CLI docs are up to date' : `Updated ${stale.join(', ')}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
