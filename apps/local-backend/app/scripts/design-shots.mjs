// Screenshots of the app's screens (spec ws17: phase D, the Agents screen and the Share dialog) at the window sizes the
// reviewer checklist names, 1280 × 800, 1180 × 760 and the 800 × 600 minimum, in dark and light, to hold against
// `specs/ws17-backend-app-v2/designs/`.
//
// It creates a throwaway backends folder with three sample backends: Shop (the products preset, plus a GraphQL,
// WebSocket, SSE and capture route so every route kind has a screen), Empty (no routes) and Paused (never started). It
// runs the engine's `web` command, signs in, sends Shop a few requests so Traffic has rows, then takes each visit below
// at each size and tone. A visit that cannot be reached is logged and listed under `skipped` in `design-shots.json`,
// with the reason; the run fails only when no screenshot was taken at all.
//
// Build the web dashboard first (`yarn workspace @rn-tempo/local-backend build:dashboard`) and install Chromium
// (`yarn playwright install chromium`). Run: `node scripts/design-shots.mjs --out <dir>`.
//
// The design gate (spec T17.M10) also needs lossless files:
//   --png                     also writes `<visit>-<size>-<tone>.png` next to each JPEG (the baselines are these).
//   --compare <baselineDir>   writes the PNG files, compares each with the file of the same name in <baselineDir>,
//                             writes `diff-<name>.png` for every shot that moved and `compare.json`, and exits 1 when a
//                             shot differs by more than `--threshold` percent of its pixels (default 0.1), or when a
//                             baseline shot was not taken. A pixel differs when a channel moves by more than
//                             `--tolerance` (0 to 255, default 8). A shot with no baseline is listed as `new`.
//                             An absent or empty <baselineDir> skips the comparison with a notice.
// Baselines are made in CI only (Linux Chromium with the apt fonts): see `design-baseline/README.md`.
//
// The responsiveness check (spec T17.M23, UX review section 4):
//   --only <ids>              takes only these visits (comma-separated ids).
//   --port <n>                the first of the three sample backends' ports (default 8443, which the baselines show).
//   --layout                  visits every place at 800 × 600, 960 × 760, 1180 × 760 and 1440 × 900 in dark, and in each
//                             runs the review's two checks on `main`: no two sibling column boxes intersect (no-overlap),
//                             and no element that scrolls sideways is wider than its box, unless it is marked
//                             `data-scroll-x` (no-overflow). Writes `layout.json` and exits 1 when a check fails.
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { chromium } from 'playwright';

import { decodePng, diffImages, encodePng } from './image-diff.mjs';
import { cli, signIn, startWeb } from './web-session.mjs';

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: 'design-shots' },
    png: { type: 'boolean', default: false },
    compare: { type: 'string' },
    threshold: { type: 'string', default: '0.1' },
    tolerance: { type: 'string', default: '8' },
    layout: { type: 'boolean', default: false },
    // The first of the three sample ports. The baselines show 8443; pass another when this computer already uses it.
    port: { type: 'string', default: '8443' },
    // A comma-separated list of visit ids to take, for a quick look at a few screens.
    only: { type: 'string' },
  },
});
const out = resolve(values.out);
const baselineDir = values.compare === undefined ? undefined : resolve(values.compare);
const threshold = Number(values.threshold);
const tolerance = Number(values.tolerance);
if (!Number.isFinite(threshold) || threshold < 0 || !Number.isFinite(tolerance) || tolerance < 0) {
  console.error('--threshold and --tolerance are numbers of zero or more.');
  process.exit(2);
}
const writePng = values.png || baselineDir !== undefined;

const layoutMode = values.layout;
const only = values.only === undefined ? undefined : new Set(values.only.split(','));
const SIZES = layoutMode
  ? [
      { id: '800', width: 800, height: 600 },
      { id: '960', width: 960, height: 760 },
      { id: '1180', width: 1180, height: 760 },
      { id: '1440', width: 1440, height: 900 },
    ]
  : [
      { id: '1280', width: 1280, height: 800 },
      { id: '1180', width: 1180, height: 760 },
      { id: '800', width: 800, height: 600 },
    ];
const TONES = layoutMode ? ['dark'] : ['dark', 'light'];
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
 * Settings (from the backend's Home card menu). `steps` are clicked in order, then `probe` is waited for. Probes take an
 * accessible role and name, as `getByRole` does (names match case-insensitively unless `exact`). `place` Agents is
 * opened from the rail like Mocks and Content.
 */
const VISITS = [
  { id: 'home', screens: 'A1', place: 'Home', probe: { role: 'heading', name: 'Workspace', level: 1 } },
  {
    id: 'requests',
    screens: 'R1',
    place: 'Requests',
    steps: [
      { role: 'button', name: 'Show collections', ifVisible: true },
      { role: 'button', name: 'New request', exact: true, within: { role: 'navigation', name: 'Collections' } },
    ],
    probe: { role: 'textbox', name: 'URL' },
  },
  {
    id: 'connect',
    screens: 'C1',
    place: 'Mocks',
    steps: [{ role: 'button', name: 'Connect', exact: true }],
    probe: { role: 'dialog' },
  },
  { id: 'share', screens: 'I2', place: 'Share', probe: { role: 'heading', name: 'Share', level: 1 } },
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
    id: 'content-entry-arabic',
    screens: 'D1 (Arabic, right to left)',
    place: 'Content',
    steps: [inContent('Content'), { role: 'button', name: /^Open / }, { role: 'tab', name: /^ar/ }],
    probe: { role: 'tab', name: /^ar/ },
  },
  {
    id: 'content-entry-nine-locales',
    screens: 'D1 (nine locales, M4)',
    place: 'Content',
    steps: [inContent('Content'), { role: 'button', name: /^Open / }],
    probe: { role: 'button', name: 'More languages' },
  },
  {
    id: 'content-types',
    screens: 'D7',
    place: 'Content',
    steps: [inContent('Content'), { role: 'tab', name: 'Fields and locales' }],
  },
  {
    id: 'agents',
    screens: 'G1, G2',
    place: 'Agents',
    probe: { role: 'heading', name: 'Agents', level: 1 },
  },
  {
    id: 'share-dialog',
    screens: 'I1 (Connect, Share a link)',
    place: 'Mocks',
    steps: [
      { role: 'button', name: 'Connect', exact: true },
      { role: 'tab', name: 'Share a link', exact: true },
    ],
    probe: { role: 'tabpanel', name: 'Share a link' },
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
  return scope
    .getByRole(probe.role, {
      name: probe.name,
      exact: probe.exact === true,
      ...(probe.level === undefined ? {} : { level: probe.level }),
    })
    .first();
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
  if (visit.place === 'Home') return;
  if (visit.place === 'Agents' || visit.place === 'Share') {
    await rail(page, visit.place).click({ timeout: STEP_TIMEOUT });
    return;
  }
  if (visit.place === 'Traffic' || visit.place === 'Settings') {
    // Traffic and Settings sit in the card's ⋮ menu (UX-16).
    await card(page, backend)
      .getByRole('button', { name: `More actions for ${backend}`, exact: true })
      .click({ timeout: STEP_TIMEOUT });
    await page.getByRole('menuitem', { name: visit.place, exact: true }).click({ timeout: STEP_TIMEOUT });
  } else {
    await card(page, backend)
      .getByRole('button', { name: `Open ${backend}`, exact: true })
      .click({ timeout: STEP_TIMEOUT });
    await rail(page, visit.place).click({ timeout: STEP_TIMEOUT });
  }
}

/**
 * What changes on every run: clock times, the milliseconds each sample request took, and the last-hour chart, whose
 * bars and "peak at" time move with the minute the run happens in.
 */
const VOLATILE =
  'time, [aria-label="Requests"] td.traffic-mono, [aria-label="Recent from your app"] td:nth-child(4), [aria-label="Last hour"] .traffic-hour-head .traffic-mono, .traffic-bars';

/**
 * The LAN address shown in Settings and on the backend cards is the machine's own, so every runner draws a different
 * one, and a longer address wraps the text below it. The shots use this one instead.
 */
const SHOT_LAN = '192.168.1.20';

/**
 * A masked time still takes the width of its text, and "1:05 PM" is narrower than "12:05 PM", so a table column or a
 * line of text moved with the hour the run happened in. Before each shot every time element gets one fixed width for
 * its kind (a date and time, or a clock time) so the layout no longer depends on when the shots are taken.
 */
function steadyTimes() {
  for (const time of document.querySelectorAll('time')) {
    const width = /\d{4}/.test(time.textContent ?? '') ? 24 : 12;
    time.style.display = 'inline-block';
    time.style.width = `${String(width)}ch`;
    time.style.overflow = 'hidden';
    time.style.whiteSpace = 'nowrap';
    time.style.verticalAlign = 'bottom';
  }
}

/**
 * The UX review's two layout checks (section 4), run in the page on `main`. No-overlap: in every grid or row-flex box,
 * no two in-flow children intersect by more than a pixel. No-overflow: no element whose `overflow-x` is not `visible`
 * is wider inside than its box (by more than 2 px), unless it or an ancestor is marked `data-scroll-x`. Text cut with
 * an ellipsis and a text field's own text are not counted: neither scrolls the layout. The window itself must not
 * scroll sideways either.
 */
function layoutProblems() {
  const problems = [];
  const main = document.querySelector('main');
  if (main === null) return ['no main element'];
  const name = (element) => {
    const label = element.getAttribute('aria-label');
    const classes = [...element.classList].slice(0, 2).join('.');
    return `${element.tagName.toLowerCase()}${classes ? `.${classes}` : ''}${label ? `[${label}]` : ''}`;
  };
  const visible = (element) => {
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (style.position === 'absolute' || style.position === 'fixed') return false;
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  };
  if (document.documentElement.scrollWidth > window.innerWidth + 2)
    problems.push(`window scrolls sideways (${document.documentElement.scrollWidth} > ${window.innerWidth})`);
  for (const element of [main, ...main.querySelectorAll('*')]) {
    if (!visible(element)) continue;
    const style = getComputedStyle(element);
    const flexRow = style.display.includes('flex') && !style.flexDirection.startsWith('column');
    if (style.display.includes('grid') || flexRow) {
      const children = [...element.children].filter(visible);
      const boxes = children.map((child) => child.getBoundingClientRect());
      for (let a = 0; a < boxes.length; a += 1)
        for (let b = a + 1; b < boxes.length; b += 1) {
          const x = Math.min(boxes[a].right, boxes[b].right) - Math.max(boxes[a].left, boxes[b].left);
          const y = Math.min(boxes[a].bottom, boxes[b].bottom) - Math.max(boxes[a].top, boxes[b].top);
          if (x > 1 && y > 1)
            problems.push(`overlap: ${name(children[a])} and ${name(children[b])} in ${name(element)}`);
        }
    }
    // Text cut with an ellipsis, and a text field's own text, are not sideways scroll.
    const clipsText = style.textOverflow === 'ellipsis' || element.matches('input, textarea');
    if (style.overflowX !== 'visible' && !clipsText && element.scrollWidth > element.clientWidth + 2 && element.closest('[data-scroll-x]') === null)
      problems.push(`overflow: ${name(element)} (${element.scrollWidth} > ${element.clientWidth})`);
  }
  return [...new Set(problems)];
}
const layout = [];

const visits = new Map(
  VISITS.map((visit) => [visit.id, { id: visit.id, screens: visit.screens, shots: {} }]),
);
const skipped = [];
let taken = 0;

async function take(page, visit, size, tone) {
  const key = `${size.id}-${tone}`;
  try {
    await open(page, visit);
    for (const action of visit.steps ?? []) {
      // An `ifVisible` step is clicked only when it shows, as a folded list's strip does in a narrow window.
      if (action.ifVisible === true) {
        const shows = await locate(page, action).waitFor({ state: 'visible', timeout: 2000 }).then(() => true, () => false);
        if (!shows) continue;
      }
      await locate(page, action).click({ timeout: STEP_TIMEOUT });
    }
    if (visit.probe !== undefined)
      await locate(page, visit.probe).waitFor({ timeout: STEP_TIMEOUT });
    // Let transitions and late queries settle.
    await page.waitForTimeout(700);
    if (layoutMode) {
      const problems = await page.evaluate(layoutProblems);
      layout.push({ visit: visit.id, size: size.id, problems });
      if (problems.length > 0) console.warn(`layout ${visit.id} (${size.id}): ${problems.join('; ')}`);
    }
    await page.evaluate(steadyTimes);
    const file = `${visit.id}-${key}.jpg`;
    await page.screenshot({ path: join(out, file), type: 'jpeg', quality: 80 });
    if (writePng) {
      // The lossless file the baselines and the diff use. Times and durations change on every run, so they are
      // painted over; animations are off so a transition cannot catch the shot half way.
      await page.screenshot({
        path: join(out, `${visit.id}-${key}.png`),
        type: 'png',
        animations: 'disabled',
        caret: 'hide',
        mask: [page.locator(VOLATILE)],
        maskColor: '#808080',
      });
    }
    visits.get(visit.id).shots[key] = file;
    taken += 1;
    console.log(`saved ${file}`);
  } catch (failure) {
    const reason = failure instanceof Error ? failure.message.split('\n')[0] : String(failure);
    skipped.push({ visit: visit.id, size: size.id, tone, reason });
    console.warn(`skipped ${visit.id} (${key}): ${reason}`);
    // What the page showed when the visit failed, to see why without a rerun.
    await page.screenshot({ path: join(out, `skipped-${visit.id}-${key}.jpg`), type: 'jpeg', quality: 70 }).catch(() => undefined);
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
const firstPort = Number(values.port);
create('shop', 'Shop', 'products', String(firstPort));
create('empty', 'Empty', 'empty', String(firstPort + 1));
create('paused', 'Paused', 'empty', String(firstPort + 2));
const shopFile = join(backends, 'shop', 'backend.json');
const shop = JSON.parse(readFileSync(shopFile, 'utf8'));
shop.endpoints.push(...EXTRA_ROUTES);
// One content type with an entry, so Content shows its entries (D1) and fields (D7) screens.
// Nine locales (M4): the tabs wrap and the ninth goes behind the More menu; pa-Arab is right to left, ku-Latn is not.
shop.content = {
  locales: ['en', 'ar', 'fr', 'es', 'de', 'tr', 'fa', 'pa-Arab', 'ku-Latn'],
  defaultLocale: 'en',
};
shop.contentTypes = [
  {
    name: 'announcement',
    label: 'Announcement',
    localized: true,
    fields: [
      { name: 'title', type: 'string', label: 'Title', required: true },
      { name: 'body', type: 'richText', label: 'Body (Markdown)' },
    ],
    seed: [
      {
        slug: 'welcome',
        status: 'published',
        values: {
          en: { title: 'Welcome', body: 'A **local announcement** from Shop.' },
          ar: { title: 'أهلاً بك', body: 'إعلان **محلي** من المتجر.' },
        },
      },
    ],
  },
];
writeFileSync(shopFile, `${JSON.stringify(shop, null, 2)}\n`);

const web = await startWeb(backends);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.route('**/__hub/backends/*/cert-info', async (route) => {
    const response = await route.fetch();
    const info = await response.json();
    const real = info.lan;
    if (real) {
      info.lan = SHOT_LAN;
      info.missingAddresses = info.missingAddresses.map((address) => (address === real ? SHOT_LAN : address));
    }
    await route.fulfill({ response, json: info });
  });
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
      for (const visit of VISITS) if (only === undefined || only.has(visit.id)) await take(page, visit, size, tone);
    }
  }
} finally {
  await browser.close();
  web.child.kill('SIGTERM');
  rmSync(work, { recursive: true, force: true });
}

if (layoutMode) {
  const failed = layout.filter((entry) => entry.problems.length > 0);
  writeFileSync(join(out, 'layout.json'), `${JSON.stringify({ failed: failed.length, checked: layout.length, layout, skipped }, null, 2)}\n`);
  for (const size of SIZES) {
    const rows = layout.filter((entry) => entry.size === size.id);
    const bad = rows.filter((entry) => entry.problems.length > 0);
    console.log(`${size.id}: ${String(rows.length - bad.length)} of ${String(rows.length)} visits pass${bad.length > 0 ? ` (fails: ${bad.map((entry) => entry.visit).join(', ')})` : ''}`);
  }
  if (failed.length > 0 || skipped.length > 0) process.exitCode = 1;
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
if (baselineDir !== undefined) process.exitCode = compareWithBaseline();

/**
 * Compares each PNG taken with the baseline of the same name. Returns the exit code: 1 when a shot moved by more than
 * the threshold or a baseline shot was not taken, and 0 otherwise (also when there is no baseline yet).
 */
function compareWithBaseline() {
  const names = existsSync(baselineDir)
    ? readdirSync(baselineDir).filter((name) => name.endsWith('.png'))
    : [];
  if (names.length === 0) {
    console.log(`::notice::No baseline in ${baselineDir}, so nothing was compared.`);
    return 0;
  }
  const takenFiles = new Set(
    readdirSync(out).filter((name) => name.endsWith('.png') && !name.startsWith('diff-')),
  );
  const shots = [];
  for (const name of [...new Set([...names, ...takenFiles])].sort()) {
    if (!takenFiles.has(name)) {
      shots.push({ name, status: 'missing', differing: null, total: null, percent: null });
      continue;
    }
    if (!names.includes(name)) {
      shots.push({ name, status: 'new', differing: null, total: null, percent: null });
      continue;
    }
    const result = diffImages(
      decodePng(readFileSync(join(baselineDir, name))),
      decodePng(readFileSync(join(out, name))),
      tolerance,
    );
    const percent = (result.differing / result.total) * 100;
    if (result.differing > 0 && result.diff !== null) {
      writeFileSync(join(out, `diff-${name}`), encodePng(result.diff));
    }
    shots.push({
      name,
      status: percent > threshold || !result.sameSize ? 'failed' : 'passed',
      sameSize: result.sameSize,
      differing: result.differing,
      total: result.total,
      percent: Number(percent.toFixed(4)),
    });
  }
  const failed = shots.filter((shot) => shot.status === 'failed' || shot.status === 'missing');
  writeFileSync(
    join(out, 'compare.json'),
    `${JSON.stringify({ threshold, tolerance, failed: failed.length, shots }, null, 2)}\n`,
  );
  for (const shot of shots) {
    if (shot.status === 'passed') continue;
    const detail = shot.percent === null ? '' : ` (${String(shot.percent)}% of the pixels)`;
    console.error(`${shot.status}: ${shot.name}${detail}`);
  }
  console.log(
    `${String(shots.length - failed.length)} of ${String(shots.length)} shots match the baseline (threshold ${String(threshold)}%, tolerance ${String(tolerance)}).`,
  );
  return failed.length > 0 ? 1 : 0;
}
