import { readFileSync } from 'node:fs';

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import type { TeamApi } from '../api/team';
import type { BackendStatus, RequestEvent } from '../api/types';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { DEFERRED, OLD_FEATURES, OLD_SETTINGS_SECTIONS, OLD_TAB_FILES, OLD_TABS, type Mounted, type OldFeature, type Probe, type Where } from './coverage';
import { initialSignalState, saveSignalState, signalReducer, type Place } from './signalStore';
import { Window } from './Window';

const DESIGNS = '../../../specs/ws17-backend-app-v2';
const screenIds = new Set((JSON.parse(readFileSync(`${DESIGNS}/designs/screen-ids-night-yard.json`, 'utf8')) as { screens: { id: string }[] }).screens.map((item) => item.id));
const spec = readFileSync(`${DESIGNS}/spec.md`, 'utf8');
/** Glob keys are relative to this folder; the map names files from `src/`. */
const fromSrc = (keys: Record<string, unknown>) => Object.keys(keys).map((key) => (key.startsWith('./') ? `yard/${key.slice(2)}` : key.replace(/^\.\.\//, '')));
/** The old tab files still in the tree (a deleted one drops out of this list, and its entries stay as the record). */
const oldFiles = fromSrc(import.meta.glob(['../tabs/*.tsx', '!../tabs/*.test.tsx']));
const sourceFiles = new Set(fromSrc(import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}'])));

const mounted = OLD_FEATURES.filter((item): item is OldFeature & { home: Mounted } => item.home.status === 'mounted');
const missing = OLD_FEATURES.flatMap((item) => (item.home.status === 'missing' ? [{ ...item, home: item.home }] : []));

const definition = {
  name: 'shop',
  basePath: '/api',
  port: 8556,
  https: true,
  auth: { accessTtlMin: 30, refreshTtlDays: 30, seedUsers: [] },
  cors: { origins: ['http://localhost:5173'], credentials: false, maxAge: 600 },
  faults: { failureRate: 0, failureStatus: 500 },
  collections: [{ name: 'products', rows: 1, fields: [{ name: 'title', type: 'string' }] }],
  endpoints: [
    { id: 'get.products', type: 'crud', method: 'GET', path: '/products', collection: 'products', action: 'list' },
    { id: 'graphql', type: 'graphql', method: 'POST', path: '/graphql' },
    { id: 'live.orders', type: 'websocket', method: 'GET', path: '/live/orders' },
    { id: 'stripe', type: 'inbox', method: 'POST', path: '/inbox/stripe' },
  ],
};
const contentType = { name: 'article', label: 'Article', entries: 0, fields: [{ name: 'title', type: 'string', required: true }] };
const requests: RequestEvent['entry'][] = [
  {
    id: 1,
    at: new Date().toISOString(),
    method: 'GET',
    url: '/api/products',
    status: 200,
    ms: 4,
    matchedBy: 'normal',
    requestIssues: [{ path: '$.title', message: 'must be a string' }],
    req: { headers: {} },
    res: { body: [] },
  },
  { id: 2, at: new Date().toISOString(), method: 'POST', url: '/api/inbox/stripe', status: 200, ms: 2, req: { headers: {}, body: '[14 bytes captured by the inbox]' }, res: { body: { ok: true } } },
];

/** One request the capture route kept. */
const captured = { id: 7, endpointId: 'stripe', at: new Date().toISOString(), method: 'POST', path: '/api/inbox/stripe', size: 11, status: 200 };
const unused = () => Promise.reject(new Error('Not in this test'));
const team: TeamApi = {
  me: () =>
    Promise.resolve({
      publicOrigin: null,
      account: { id: 1, email: 'admin@example.test', name: 'Admin', owner: false, disabled: false, totp: false, recoveryCodesLeft: 0, invitePending: false, createdAt: '2026-01-01', lastLoginAt: null },
      memberships: [{ backendId: RUNNING.path, role: 'admin' }],
    }),
  changePassword: unused,
  totpSetup: unused,
  totpEnable: unused,
  totpDisable: unused,
  newRecoveryCodes: unused,
  members: () => Promise.resolve([]),
  invite: unused,
  setRole: unused,
  removeMember: unused,
  resetTotp: unused,
  resetLink: unused,
  accounts: () => Promise.resolve([]),
  setDisabled: unused,
  apiKeys: () => Promise.resolve([]),
  createApiKey: unused,
  revokeApiKey: unused,
  audit: () => Promise.resolve({ entries: [], total: 0 }),
};

/** One running, stopped or failed backend with everything its places read, at the place the feature lives in. */
function openWindow(where: Where) {
  const backend: BackendStatus = where === 'stopped' ? STOPPED : where === 'error' ? { ...STOPPED, state: 'error', error: 'Port 8556 is in use' } : RUNNING;
  const place: Place | null = where === 'home' ? null : where === 'stopped' || where === 'error' ? 'mocks' : where === 'team' ? 'settings' : where;
  if (place !== null) saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: backend.path, place }));
  let push: (event: RequestEvent) => void = () => undefined;
  const api = makeApi({
    ...(where === 'team' ? { team } : {}),
    listBackends: () => Promise.resolve([backend]),
    onRequest: (handler) => {
      push = handler;
      return Promise.resolve(() => undefined);
    },
    subscribeRequests: (path) => {
      for (const entry of requests) push({ backend: path, entry });
      return Promise.resolve();
    },
    engineLog: () => Promise.resolve(['{"level":30,"msg":"engine started"}']),
    admin: adminRoutes({
      'GET /definition': () => definition,
      'GET /scenarios': () => ({ active: {}, endpoints: [] }),
      'GET /stats': () => ({ requestsPerMinute: 0, total: 0, errors: 0, errorRate: 0, collections: {}, endpoints: [] }),
      'GET /collections': () => definition.collections,
      'GET /data/products': () => ({ rows: [{ id: 1, title: 'Lamp' }], total: 1, skip: 0, limit: 50 }),
      'GET /users': () => ({ users: [], total: 0, skip: 0, limit: 100 }),
      'GET /sessions': () => ({ sessions: [] }),
      'GET /media': () => ({ items: [], total: 0, skip: 0, limit: 60 }),
      'GET /media/usage': () => ({ files: 0, bytes: 0, maxBytes: 1 }),
      'GET /content/config': () => ({ mount: '/content', locales: ['en', 'ar'], defaultLocale: 'en', versionsKept: 10 }),
      'GET /content/types': () => [contentType],
      'GET /content/entries': () => ({ items: [], total: 0, skip: 0, limit: 200 }),
      'GET /oauth': () => ({ enabled: false, provider: 'google', clients: [], endpoints: { issuer: '', authorizationEndpoint: '', tokenEndpoint: '', userinfoEndpoint: '', jwksUri: '', discovery: '' } }),
      'GET /push': () => ({ apns: { configured: false }, fcm: { configured: false }, history: [] }),
      'GET /webhooks': () => [],
      'GET /inbox': () => ({ entries: [captured] }),
      'GET /inbox/:id': () => ({ ...captured, query: '', headers: { 'content-type': 'application/json' }, body: '{"ok":true}', encoding: 'utf8', curl: 'curl -X POST http://localhost/api/inbox/stripe' }),
      'GET /settings/network': () => ({ network: { preset: 'instant' }, latency: {}, testMode: false }),
      'GET /settings/faults': () => ({ faults: { failureRate: 0 } }),
    }),
  });
  renderWithApi(<Window />, api);
}

type Scope = Pick<typeof screen, 'findByRole' | 'findByText'>;
async function find(probe: Probe): Promise<HTMLElement> {
  const scope: Scope = probe.within === undefined ? screen : within(await find(probe.within));
  return 'setting' in probe ? scope.findByText(probe.setting, { selector: '.settings-row-label' }) : scope.findByRole(probe.role, { name: probe.name });
}

beforeEach(() => {
  localStorage.clear();
});

describe('Coverage of the old backend view (T17.D5)', () => {
  it('AC-D5-1: maps every tab the old BackendView mounted and every old Settings section', () => {
    expect(new Set(OLD_TABS).size).toBe(OLD_TABS.length);
    expect(Object.keys(OLD_TAB_FILES)).toEqual([...OLD_TABS]);
    expect(new Set(OLD_SETTINGS_SECTIONS).size).toBe(OLD_SETTINGS_SECTIONS.length);
    expect(OLD_TABS.filter((tab) => !OLD_FEATURES.some((item) => item.tab === tab))).toEqual([]);
    expect(OLD_SETTINGS_SECTIONS.filter((name) => !OLD_FEATURES.some((item) => item.section === name))).toEqual([]);
    expect(OLD_FEATURES.filter((item) => item.tab === 'Settings' && item.section === undefined)).toEqual([]);
  });

  it('AC-D5-2: names every old tab file still in the tree, every new home exists, and the old view is gone', () => {
    const named = new Set([...OLD_FEATURES.map((item) => item.source), ...Object.values(OLD_TAB_FILES)]);
    expect(OLD_FEATURES.filter((item) => !/^(tabs|shell)\/\w+\.tsx$/.test(item.source))).toEqual([]);
    expect(oldFiles.filter((file) => !named.has(file))).toEqual([]);
    expect(fromSrc(import.meta.glob(['../shell/BackendView.tsx', '../shell/Sidebar.tsx']))).toEqual([]);
    expect(mounted.map((item) => item.home.component).filter((file) => !sourceFiles.has(file))).toEqual([]);
    expect(new Set(OLD_FEATURES.map((item) => item.id)).size).toBe(OLD_FEATURES.length);
  });

  it('AC-D5-3: uses only Night Yard screen IDs', () => {
    const used = [...OLD_FEATURES.flatMap((item) => item.home.screens), ...DEFERRED.flatMap((item) => item.screens)];
    expect(used.filter((id) => !screenIds.has(id))).toEqual([]);
    expect(OLD_FEATURES.filter((item) => item.home.screens.length === 0)).toEqual([]);
  });

  it('AC-D5-4: lets a feature go without a home only while its spec task is open, and defers only to tasks in the spec', () => {
    for (const item of missing) {
      expect(item.home.note).not.toBe('');
      expect(spec, `${item.id} waits for ${item.home.task}`).toContain(`- [ ] **${item.home.task}**`);
    }
    for (const item of DEFERRED) for (const task of item.tasks) expect(spec, `${item.what} waits for ${task}`).toContain(`**${task}**`);
  });

  it.each(mounted.map((item) => [item.id, item.home.screens.join(', '), item.home.component, item] as const))(
    'AC-D5-5: %s has a mounted home (%s, %s)',
    async (_id, _screens, _component, item) => {
      openWindow(item.home.where);
      for (const step of item.home.steps ?? []) {
        const element = await find(step);
        if (step.type === undefined) await userEvent.click(element);
        else await userEvent.type(element, step.type);
      }
      expect(await find(item.home.probe)).toBeInTheDocument();
    },
  );
});
