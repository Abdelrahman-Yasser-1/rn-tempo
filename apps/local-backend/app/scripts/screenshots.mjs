// Takes dark and light screenshots of the app's main screens, for pull requests that change the UI.
//
// It creates a throwaway backends folder with one sample backend, runs the engine's `web` command on it, signs in with
// the login code the engine prints, and walks Home, Mocks, Content, Requests, Traffic, Settings, Agents and Share once
// per tone: the rail's places, and Traffic and Settings from the backend's card on Home. The PNG files and `shots.json`
// (one entry per screen, with its dark and light file names) go to --out.
//
// Build the web dashboard first (`yarn workspace @rn-tempo/local-backend build:dashboard`) and install Chromium
// (`yarn playwright install chromium`). A screen that cannot be reached is logged and left out; the run fails only
// when no screenshot was taken at all. With --guide <dir> it also takes the guide recipes' screenshots (guide-shots.mjs).
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { chromium } from 'playwright';

import { shootRecipes } from './guide-shots.mjs';

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = resolve(appDir, '../engine/src/cli.ts');
const { values } = parseArgs({
  options: { out: { type: 'string', default: 'screenshots' }, guide: { type: 'string' } },
});
const out = resolve(values.out);
const guideOut = values.guide === undefined ? undefined : resolve(values.guide);

const BACKEND = 'Shop';
/** Places the rail opens for the backend, then the drill-downs on its Home card, then the rail's other places. */
const RAIL_PLACES = ['Mocks', 'Content', 'Requests'];
const CARD_PLACES = ['Traffic', 'Settings'];
const AREAS = ['Agents', 'Share'];
const TONES = ['dark', 'light'];
const STEP_TIMEOUT = 15_000;

/** Runs `web` and resolves once the engine has printed its address and the one-time login code. */
function startWeb(backendsDir) {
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

const screens = new Map();
let taken = 0;

async function shoot(page, screen, tone) {
  // Let transitions and late queries settle.
  await page.waitForTimeout(600);
  const slug = screen.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const file = `${slug}-${tone}.png`;
  await page.screenshot({ path: join(out, file) });
  const entry = screens.get(screen) ?? { name: screen };
  entry[tone] = file;
  screens.set(screen, entry);
  taken += 1;
  console.log(`saved ${file}`);
}

/** Runs one step; a failure is logged and the walk goes on. */
async function step(label, action) {
  try {
    await action();
    return true;
  } catch (failure) {
    console.warn(
      `skipped ${label}: ${failure instanceof Error ? failure.message.split('\n')[0] : String(failure)}`,
    );
    return false;
  }
}

async function signIn(page, origin, code) {
  await page.goto(`${origin}/login`);
  await page.getByLabel('Login code').fill(code, { timeout: STEP_TIMEOUT });
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Workspace' }).waitFor({ timeout: 30_000 });
}

function rail(page, name) {
  return page.getByRole('navigation', { name: 'Places' }).getByRole('button', { name, exact: true });
}

async function goHome(page) {
  await rail(page, 'Home').click({ timeout: STEP_TIMEOUT });
  await page.getByRole('heading', { name: 'Workspace', level: 1 }).waitFor({ timeout: 30_000 });
}

function card(page) {
  return page.getByRole('listitem', { name: BACKEND });
}

async function startBackend(page) {
  const start = card(page).getByRole('button', { name: 'Start', exact: true });
  if (await start.isVisible()) {
    await start.click();
    await card(page).getByRole('button', { name: 'Stop', exact: true }).waitFor({ timeout: 30_000 });
  }
}

async function heading(page, name) {
  await page.getByRole('heading', { name, level: 1 }).waitFor({ state: 'attached', timeout: STEP_TIMEOUT });
}

async function walk(page, origin, tone, first) {
  await page.evaluate((value) => {
    localStorage.setItem('studio.theme.v1', value);
  }, tone);
  await page.goto(`${origin}/`);
  // The app reopens the last screen, so go back to Home from the rail.
  await page
    .getByRole('heading', { level: 1 })
    .first()
    .waitFor({ state: 'attached', timeout: 30_000 });
  if (!(await step(`Home (${tone})`, () => goHome(page)))) return;
  if (first) await step(`starting ${BACKEND}`, () => startBackend(page));
  const applied = await page.evaluate(() => document.documentElement.dataset.tone);
  if (applied !== tone) console.warn(`asked for ${tone}, the page shows ${String(applied)}`);
  await step(`Home shot (${tone})`, () => shoot(page, 'Home', tone));
  for (const place of RAIL_PLACES) {
    await step(`${place} (${tone})`, async () => {
      await rail(page, place).click({ timeout: STEP_TIMEOUT });
      await heading(page, place);
      await shoot(page, place, tone);
    });
  }
  for (const place of CARD_PLACES) {
    await step(`${place} (${tone})`, async () => {
      await goHome(page);
      await card(page).getByRole('button', { name: place, exact: true }).click({ timeout: STEP_TIMEOUT });
      await heading(page, place);
      await shoot(page, place, tone);
    });
  }
  for (const area of AREAS) {
    await step(`${area} (${tone})`, async () => {
      await rail(page, area).click({ timeout: STEP_TIMEOUT });
      await heading(page, area);
      await shoot(page, area, tone);
    });
  }
}

const work = mkdtempSync(join(tmpdir(), 'app-shots-'));
const backends = join(work, 'backends');
mkdirSync(backends);
mkdirSync(out, { recursive: true });
execFileSync(
  process.execPath,
  [cli, 'create', join(backends, 'shop'), '--name', BACKEND, '--preset', 'products'],
  { stdio: 'inherit' },
);

const web = await startWeb(backends);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await signIn(page, web.origin, web.code);
  for (const [index, tone] of TONES.entries()) {
    await page.emulateMedia({ colorScheme: tone });
    await walk(page, web.origin, tone, index === 0);
  }
  if (guideOut !== undefined) {
    mkdirSync(guideOut, { recursive: true });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.evaluate(() => localStorage.setItem('studio.theme.v1', 'light'));
    await page.goto(`${web.origin}/`);
    const recipes = await shootRecipes({ page, out: guideOut, step, goHome, rail, card, heading });
    writeFileSync(join(guideOut, 'guide-shots.json'), `${JSON.stringify(recipes, null, 2)}\n`);
    console.log(`${recipes.length} guide screenshots in ${guideOut}`);
  }
} finally {
  await browser.close();
  web.child.kill('SIGTERM');
  rmSync(work, { recursive: true, force: true });
}

writeFileSync(join(out, 'shots.json'), `${JSON.stringify([...screens.values()], null, 2)}\n`);
if (taken === 0) {
  console.error('No screenshot was taken.');
  process.exit(1);
}
console.log(`${taken} screenshots in ${out}`);
