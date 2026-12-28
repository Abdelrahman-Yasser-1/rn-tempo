// Creates a project from this checkout and installs it, without npm: `yarn create:local Demo --features none`.
// The project lands next to this repository, or in the folder given with --cwd.
// The shared @rn-tempo/* packages and the CLI are packed into the project's .tempo/packages/, because a new
// project normally installs them from npm. Every option of @rn-tempo/create-app works here too.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = path.resolve(import.meta.dirname, '..');
const PACKAGES_DIR = '.tempo/packages';
const CLI = path.join(REPO, 'packages/cli/dist/create.mjs');
const PACKAGES = [
  '@rn-tempo/commitlint-config',
  '@rn-tempo/contracts',
  '@rn-tempo/eslint-config',
  '@rn-tempo/prettier-config',
  '@rn-tempo/tsconfig',
  '@rn-tempo/create-app',
];

const tarball = (name) => `${PACKAGES_DIR}/${name.replace('@', '').replace('/', '-')}.tgz`;

/** The project's package.json with every local package read from its packed file, nested ones included. */
export function useLocalPackages(pkg, names = PACKAGES) {
  const specs = Object.fromEntries(names.map((name) => [name, `file:./${tarball(name)}`]));
  const devDependencies = Object.fromEntries(
    Object.entries(pkg.devDependencies).map(([name, spec]) => [name, specs[name] ?? spec]),
  );
  return { ...pkg, devDependencies, resolutions: { ...pkg.resolutions, ...specs } };
}

function run(command, args, cwd) {
  const { status } = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    // The lockfile changes: the packages come from files instead of npm.
    env: { ...process.env, YARN_ENABLE_IMMUTABLE_INSTALLS: 'false' },
  });
  if (status !== 0) {
    process.exit(status ?? 1);
  }
}

/** Runs @rn-tempo/create-app without npm or git and returns the folder it made. */
function createProject(name, options) {
  const local = ['--template', path.join(REPO, 'template'), '--yes', '--json', '--skip-install', '--skip-git'];
  const cwd = options.some((option) => option.startsWith('--cwd')) ? [] : ['--cwd', path.dirname(REPO)];
  const { status, stdout } = spawnSync('node', [CLI, name, ...local, ...cwd, ...options], {
    stdio: ['inherit', 'pipe', 'inherit'],
    encoding: 'utf8',
  });
  if (status !== 0) {
    process.stderr.write(stdout);
    process.exit(status ?? 1);
  }
  return JSON.parse(stdout).dir;
}

function main([name, ...options]) {
  if (!name || name.startsWith('-')) {
    console.error('Usage: yarn create:local <Name> [--cwd <folder>] [@rn-tempo/create-app options]');
    process.exit(1);
  }
  run('yarn', ['build:tools'], REPO);
  const project = createProject(name, options);

  mkdirSync(path.join(project, PACKAGES_DIR), { recursive: true });
  for (const name of PACKAGES) {
    run('yarn', ['workspace', name, 'pack', '--out', path.join(project, tarball(name))], REPO);
  }
  const file = path.join(project, 'package.json');
  const pkg = useLocalPackages(JSON.parse(readFileSync(file, 'utf8')));
  writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);

  run('git', ['init', '--quiet'], project);
  run('yarn', ['install'], project);
  const server = path.join(project, 'server');
  if (existsSync(server)) {
    run('yarn', ['install'], server);
  }
  run('yarn', ['tempo', 'ai', 'sync'], project);
  run('yarn', ['format'], project);
  console.log(`\nCreated ${project}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
