// The web dashboard with sample backends, for the scripts that take screenshots of it (screenshots.mjs and
// design-shots.mjs): run the engine's `web` command on a backends folder and sign in with the code it prints.
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The engine's command line, run from its TypeScript source. */
export const cli = resolve(dirname(fileURLToPath(import.meta.url)), '../../engine/src/cli.ts');

/** Runs `web` and resolves once the engine has printed its address and the one-time login code. */
export function startWeb(backendsDir) {
  const child = spawn(
    process.execPath,
    [cli, 'web', '--backends-dir', backendsDir, '--admin-port', '0', '--no-open'],
    {
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  return new Promise((resolveStart, reject) => {
    let text = '';
    const timer = setTimeout(() => {
      reject(new Error(`The engine did not print its login code:\n${text}`));
    }, 60_000);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      text += chunk;
      const url = /Dashboard:\s+(\S+)/.exec(text)?.[1];
      const code = /Login code:\s+(\S+)/.exec(text)?.[1];
      if (url !== undefined && code !== undefined) {
        clearTimeout(timer);
        resolveStart({ child, origin: new URL(url).origin, code });
      }
    });
    child.on('exit', (status) => {
      clearTimeout(timer);
      reject(new Error(`The engine stopped (exit ${status}):\n${text}`));
    });
  });
}

export async function signIn(page, origin, code, timeout = 15_000) {
  await page.goto(`${origin}/login`);
  await page.getByLabel('Login code').fill(code, { timeout });
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Workspace' }).waitFor({ timeout: 30_000 });
}
