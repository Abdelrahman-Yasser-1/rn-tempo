// Screenshots of every phase D screen (spec ws17, T17.D1–D4) at the two window sizes the reviewer checklist names,
// 1280 × 800 and the 800 × 600 minimum, in dark and light, to hold against `specs/ws17-backend-app-v2/designs/`.
//
// It creates a throwaway backends folder with three sample backends: Shop (the products preset, plus a GraphQL,
// WebSocket, SSE and capture route so every route kind has a screen), Empty (no routes) and Paused (never started). It
// runs the engine's `web` command, signs in, sends Shop a few requests so Traffic has rows, then takes each visit below
// at each size and tone. A visit that cannot be reached is logged and listed under `skipped` in `design-shots.json`,
// with the reason; the run fails only when no screenshot was taken at all.
//
// Build the web dashboard first (`yarn workspace @rn-tempo/local-backend build:dashboard`) and install Chromium
// (`yarn playwright install chromium`). Run: `node scripts/design-shots.mjs --out <dir>`.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { chromium } from 'playwright';

import { cli, signIn, startWeb } from './web-session.mjs';

const { values } = parseArgs({ options: { out: { type: 'string', default: 'design-shots' } } });
const out = resolve(values.out);

const SIZES = [
  { id: '1280', width: 1280, height: 800 },
  { id: '800', width: 800, height: 600 },
];
const TONES = ['dark', 'light'];
const STEP_TIMEOUT = 10_000;

const nav = (name) => ({ role: 'navigation', name });
const inSettings = (name) => ({
  role: 'button',
  name,
  exact: true,
  within: nav('Settings sections'),
});
const inContent = (name) => ({
  role: 'button',
  name,
  exact: true,
  within: nav('Content sections'),
});
const inTraffic = (name) => ({
  role: 'button',
  name,
  exact: true,
  within: nav('Traffic sections'),
});
const route = (name) => ({ role: 'option', name });
const products = route(/^GET \/products\b(?!\/)/);

/**
 * What to open and photograph. `backend` defaults to Shop; `place` is Mocks or Content (from the rail) or Traffic or
 * Settings (from the backend's Home card). `steps` are clicked in order, then `probe` is waited for. Probes take an
 * accessible role and name, as `getByRole` does (names match case-insensitively unless `exact`).
 */
const VISITS = [
  {
    id: 'mocks-request',
    screens: 'E1, E2',
    place: 'Mocks',
    steps: [products],
    probe: { role: 'tab', name: 'Request' },
  },
  {
    id: 'mocks-responses',
    screens: 'E3',
    place: 'Mocks',
    steps: [products, { role: 'tab', name: 'Responses' }],
  },
  {
    id: 'mocks-try-it',
    screens: 'E4',
    place: 'Mocks',
    steps: [products, { role: 'tab', name: 'Try it' }],
  },
  {
    id: 'mocks-checks',
    screens: 'E5',
    place: 'Mocks',
    steps: [route(/^GET \/app-config\b/), { role: 'tab', name: 'Checks' }],
  },
  {
    id: 'mocks-add',
    screens: 'E6',
    place: 'Mocks',
    steps: [
      { role: 'button', name: 'New route', within: { role: 'complementary', name: 'Routes' } },
    ],
    probe: { role: 'heading', name: 'Add routes' },
  },
  {
    id: 'mocks-import',
    screens: 'E6',
    place: 'Mocks',
    steps: [
      { role: 'button', name: 'New route', within: { role: 'complementary', name: 'Routes' } },
      { role: 'radio', name: 'Import a file' },
    ],
    probe: { role: 'button', name: 'Choose a file…' },
  },
  {
    id: 'mocks-graphql',
    screens: 'E7',
    place: 'Mocks',
    steps: [route(/^POST \/graphql/)],
    probe: { role: 'form', name: 'GraphQL operation' },
  },
  {
    id: 'mocks-websocket',
    screens: 'E7',
    place: 'Mocks',
    steps: [route(/^GET \/live\/orders/)],
    probe: { role: 'form', name: 'Send a message' },
  },
  { id: 'mocks-sse', screens: 'E7', place: 'Mocks', steps: [route(/^GET \/live\/feed/)] },
  {
    id: 'mocks-capture',
    screens: 'E7',
    place: 'Mocks',
    steps: [route(/\/inbox\/stripe/)],
    probe: { role: 'button', name: 'Clear' },
  },
  { id: 'mocks-empty', screens: 'E8, X2', backend: 'Empty', place: 'Mocks' },
  { id: 'mocks-stopped', screens: 'X3', backend: 'Paused', place: 'Mocks' },
  {
    id: 'content-tables',
    screens: 'D2',
    place: 'Content',
    probe: { role: 'grid', name: 'Records of products' },
  },
  {
    id: 'content-record',
    screens: 'D3',
    place: 'Content',
    steps: [{ role: 'button', name: 'New record' }],
    probe: { role: 'heading', name: 'New record' },
  },
  {
    id: 'content-fields',
    screens: 'D4',
    place: 'Content',
    steps: [{ role: 'tab', name: /^Fields/ }],
    probe: { role: 'table', name: 'Fields of products' },
  },
  {
    id: 'content-users',
    screens: 'D5',
    place: 'Content',
    steps: [inContent('Users and tokens')],
    probe: { role: 'heading', name: 'Signed in now' },
  },
  { id: 'content-media', screens: 'D6', place: 'Content', steps: [inContent('Media')] },
  {
    id: 'content-entries',
    screens: 'D1',
    place: 'Content',
    steps: [inContent('Content')],
    probe: { role: 'button', name: 'New entry' },
  },
  {
    id: 'content-entry',
    screens: 'D1',
    place: 'Content',
    steps: [inContent('Content'), { role: 'button', name: 'New entry' }],
  },
  {
    id: 'content-types',
    screens: 'D7',
    place: 'Content',
    steps: [inContent('Content'), { role: 'tab', name: 'Fields and locales' }],
  },
  {
    id: 'traffic-live',
    screens: 'T1',
    place: 'Traffic',
    probe: { role: 'table', name: 'Requests' },
  },
  {
    id: 'traffic-detail',
    screens: 'T2',
    place: 'Traffic',
    steps: [
      {
        role: 'button',
        name: '/products',
        exact: true,
        within: { role: 'table', name: 'Requests' },
      },
    ],
    probe: { role: 'complementary', name: 'Request detail' },
  },
  { id: 'traffic-log', screens: 'T3', place: 'Traffic', steps: [inTraffic('Server log')] },
  { id: 'traffic-send', screens: 'T4', place: 'Traffic', steps: [inTraffic('Send to app')] },
  {
    id: 'settings-server',
    screens: 'S1, S2',
    place: 'Settings',
    probe: { role: 'navigation', name: 'Settings sections' },
  },
  { id: 'settings-responses', screens: 'S1', place: 'Settings', steps: [inSettings('Responses')] },
  { id: 'settings-simulate', screens: 'S3', place: 'Settings', steps: [inSettings('Simulate')] },
  {
    id: 'settings-sign-in',
    screens: 'S4',
    place: 'Settings',
    steps: [inSettings('Sign-in and OAuth')],
  },
  {
    id: 'settings-push',
    screens: 'S5',
    place: 'Settings',
    steps: [inSettings('Push and webhooks')],
  },
  {
    id: 'settings-tests',
    screens: 'S6',
    place: 'Settings',
    steps: [inSettings('Automated tests')],
  },
  { id: 'settings-backup', screens: 'S8', place: 'Settings', steps: [inSettings('Backup')] },
];

/** Shop gets one route of each kind the products preset lacks. */
const EXTRA_ROUTES = [
  { id: 'graphql', type: 'graphql', method: 'POST', path: '/graphql' },
  { id: 'live.orders', type: 'websocket', method: 'GET', path: '/live/orders' },
  { id: 'live.feed', type: 'sse', method: 'GET', path: '/live/feed' },
  { id: 'stripe', type: 'inbox', method: 'POST', path: '/inbox/stripe' },
  // A fixed-response route, because Checks (E5) shows on those only.
  {
    id: 'app.config',
    type: 'static',
    method: 'GET',
    path: '/app-config',
    body: { maintenance: false },
  },
];

function locate(page, probe) {
  const scope = probe.within === undefined ? page : locate(page, probe.within);
  return scope.getByRole(probe.role, { name: probe.name, exact: probe.exact === true }).first();
}

function rail(page, name) {
  return page
    .getByRole('navigation', { name: 'Places' })
    .getByRole('button', { name, exact: true });
}

function card(page, backend) {
  return page.getByRole('listitem', { name: backend, exact: true });
}

async function goHome(page) {
  await page.keyboard.press('Escape');
  await rail(page, 'Home').click({ timeout: STEP_TIMEOUT });
  await page.getByRole('heading', { name: 'Workspace', level: 1 }).waitFor({ timeout: 30_000 });
}

/** Starts a backend from its Home card. Waits for the card first, because Home draws its cards after the first load. */
async function start(page, backend) {
  const toggle = card(page, backend).getByRole('button', { name: /^(Start|Stop)$/ });
  await toggle.waitFor({ timeout: 30_000 });
  if ((await toggle.textContent())?.trim() === 'Start') {
    await toggle.click({ timeout: 30_000 });
    await card(page, backend)
      .getByRole('button', { name: 'Stop', exact: true })
      .waitFor({ timeout: 30_000 });
  }
}

/** Opens the visit's backend and place from Home, so each visit starts from the same screen. */
async function open(page, visit) {
  const backend = visit.backend ?? 'Shop';
  await goHome(page);
  if (visit.place === 'Traffic' || visit.place === 'Settings') {
    await card(page, backend)
      .getByRole('button', { name: visit.place, exact: true })
      .click({ timeout: STEP_TIMEOUT });
  } else {
    await card(page, backend)
      .getByRole('button', { name: `Open ${backend}`, exact: true })
      .click({ timeout: STEP_TIMEOUT });
    await rail(page, visit.place).click({ timeout: STEP_TIMEOUT });
  }
}

const visits = new Map(
  VISITS.map((visit) => [visit.id, { id: visit.id, screens: visit.screens, shots: {} }]),
);
const skipped = [];
let taken = 0;

async function take(page, visit, size, tone) {
  const key = `${size.id}-${tone}`;
  try {
    await open(page, visit);
    for (const action of visit.steps ?? [])
      await locate(page, action).click({ timeout: STEP_TIMEOUT });
    if (visit.probe !== undefined)
      await locate(page, visit.probe).waitFor({ timeout: STEP_TIMEOUT });
    // Let transitions and late queries settle.
    await page.waitForTimeout(700);
    const file = `${visit.id}-${key}.jpg`;
    await page.screenshot({ path: join(out, file), type: 'jpeg', quality: 80 });
    visits.get(visit.id).shots[key] = file;
    taken += 1;
    console.log(`saved ${file}`);
  } catch (failure) {
    const reason = failure instanceof Error ? failure.message.split('\n')[0] : String(failure);
    skipped.push({ visit: visit.id, size: size.id, tone, reason });
    console.warn(`skipped ${visit.id} (${key}): ${reason}`);
  }
}

const work = mkdtempSync(join(tmpdir(), 'design-shots-'));
const backends = join(work, 'backends');
mkdirSync(backends);
mkdirSync(out, { recursive: true });
// Each gets its own port, because `create` gives every new backend the same default.
const create = (dir, name, preset, port) =>
  execFileSync(
    process.execPath,
    [cli, 'create', join(backends, dir), '--name', name, '--preset', preset, '--port', port],
    {
      stdio: 'inherit',
    },
  );
create('shop', 'Shop', 'products', '8443');
create('empty', 'Empty', 'empty', '8444');
create('paused', 'Paused', 'empty', '8445');
const shopFile = join(backends, 'shop', 'backend.json');
const shop = JSON.parse(readFileSync(shopFile, 'utf8'));
shop.endpoints.push(...EXTRA_ROUTES);
// One content type with an entry, so Content shows its entries (D1) and fields (D7) screens.
shop.content = { locales: ['en'], defaultLocale: 'en' };
shop.contentTypes = [
  {
    name: 'announcement',
    label: 'Announcement',
    fields: [
      { name: 'title', type: 'string', label: 'Title', required: true },
      { name: 'body', type: 'richText', label: 'Body (Markdown)' },
    ],
    seed: [
      {
        slug: 'welcome',
        status: 'published',
        values: { en: { title: 'Welcome', body: 'A **local announcement** from Shop.' } },
      },
    ],
  },
];
writeFileSync(shopFile, `${JSON.stringify(shop, null, 2)}\n`);

const web = await startWeb(backends);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await signIn(page, web.origin, web.code);
  await start(page, 'Shop');
  await start(page, 'Empty');
  // A few requests so Traffic has rows: a list, a create, a miss and a captured webhook.
  const base = `http://127.0.0.1:${String(shop.port)}`;
  const json = { 'content-type': 'application/json' };
  for (const [path, init] of [
    ['/products', {}],
    [
      '/products',
      { method: 'POST', headers: json, body: JSON.stringify({ title: 'Desk lamp', price: 40 }) },
    ],
    ['/products/999999', {}],
    [
      '/inbox/stripe',
      { method: 'POST', headers: json, body: JSON.stringify({ type: 'charge.succeeded' }) },
    ],
  ]) {
    await fetch(`${base}${path}`, init).catch((failure) =>
      console.warn(`request ${path} failed: ${String(failure)}`),
    );
  }
  for (const tone of TONES) {
    await page.emulateMedia({ colorScheme: tone });
    await page.evaluate((value) => localStorage.setItem('studio.theme.v1', value), tone);
    await page.goto(`${web.origin}/`);
    await page
      .getByRole('heading', { level: 1 })
      .first()
      .waitFor({ state: 'attached', timeout: 30_000 });
    for (const size of SIZES) {
      await page.setViewportSize({ width: size.width, height: size.height });
      for (const visit of VISITS) await take(page, visit, size, tone);
    }
  }
} finally {
  await browser.close();
  web.child.kill('SIGTERM');
  rmSync(work, { recursive: true, force: true });
}

const result = {
  sizes: SIZES.map((size) => size.id),
  tones: TONES,
  visits: [...visits.values()],
  skipped,
};
writeFileSync(join(out, 'design-shots.json'), `${JSON.stringify(result, null, 2)}\n`);
if (taken === 0) {
  console.error('No screenshot was taken.');
  process.exit(1);
}
console.log(`${taken} screenshots in ${out}, ${skipped.length} skipped`);
