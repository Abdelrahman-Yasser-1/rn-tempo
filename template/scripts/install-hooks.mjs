// Installs the git hooks after `yarn install` (Yarn 4 runs `postinstall`, but never `prepare`).
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Why the hooks must not be installed here, or null when they should be. */
export function skipReason({ env, projectDir, gitRoot }) {
  if (env.CI) {
    return 'running in CI';
  }
  if (gitRoot === null) {
    return 'not a git repository yet; run `yarn hooks:install` after `git init`';
  }
  return gitRoot === projectDir
    ? null
    : `this folder is part of the repository at ${gitRoot}, which has its own hooks`;
}

/** Single spawn point; git and yarn are resolved from PATH on purpose. */
function exec(command, args, options) {
  return spawnSync(command, args, options);
}

/** The real path of the repository that holds `dir`, or null outside git. */
function findGitRoot(dir) {
  const result = exec('git', ['rev-parse', '--show-toplevel'], { cwd: dir, encoding: 'utf8' });
  return result.status === 0 ? realpathSync(result.stdout.trim()) : null;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const projectDir = realpathSync(process.cwd());
  const reason = skipReason({ env: process.env, projectDir, gitRoot: findGitRoot(projectDir) });
  if (reason === null) {
    const { status } = exec('yarn', ['hooks:install'], { cwd: projectDir, stdio: 'inherit' });
    process.exitCode = status ?? 1;
  } else {
    console.log(`Git hooks not installed: ${reason}.`);
  }
}
