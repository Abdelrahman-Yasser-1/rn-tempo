import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { WEB_CAPABILITIES } from '../api/client';
import type { HttpRequest } from '../api/types';
import { adminRoutes, makeApi, renderWithApi, reply, RUNNING, STOPPED } from '../test/fakeApi';
import { DemoCard } from './DemoCard';
import { createDemo, DEMO_ITEMS, DEMO_SNAPSHOT, demoPaths, markDemo } from './demo';
import { guidePages } from './index';

const fresh = { id: 'snap-1', name: DEMO_SNAPSHOT, createdAt: '2026-12-12T10:00:00Z', bytes: 10, automatic: false };

beforeEach(() => {
  localStorage.clear();
});

it('AC-11: every part of the demo links to a guide page that exists', () => {
  const ids = new Set(guidePages().map((page) => page.id));
  for (const item of DEMO_ITEMS) expect(ids.has(item.page), item.page).toBe(true);
});

it('AC-11: remembers which backends are demos', () => {
  expect(demoPaths().size).toBe(0);
  markDemo('/work/demo');
  markDemo('/work/demo');
  expect([...demoPaths()]).toEqual(['/work/demo']);
});

it('AC-11: the card opens each part where it lives and its guide page', async () => {
  const onOpen = vi.fn();
  const onGuide = vi.fn();
  const api = makeApi({ admin: adminRoutes({ 'GET /snapshots': () => ({ snapshots: [fresh] }) }) });
  renderWithApi(<DemoCard backend={RUNNING} onOpen={onOpen} onGuide={onGuide} />, api);
  const list = screen.getByRole('list', { name: 'Parts of the demo' });
  expect(within(list).getAllByRole('listitem')).toHaveLength(DEMO_ITEMS.length);
  fireEvent.click(screen.getByRole('button', { name: 'Open: Saved requests with tests' }));
  expect(onOpen).toHaveBeenCalledWith(RUNNING.path, 'runner');
  fireEvent.click(screen.getByRole('button', { name: 'Learn more: Scenario conditions' }));
  expect(onGuide).toHaveBeenCalledWith('scenario-conditions');
  expect(screen.queryByRole('button', { name: 'Open: Snapshot' })).toBeNull();
  await waitFor(() => { expect(screen.getByRole('button', { name: 'Reset demo' })).toBeEnabled(); });
});

it('AC-11: Reset demo restores the "Fresh demo" snapshot', async () => {
  const restores: string[] = [];
  const api = makeApi({
    admin: adminRoutes({
      'GET /snapshots': () => ({ snapshots: [{ ...fresh, id: 'auto', automatic: true }, fresh] }),
      'POST /snapshots/:id/restore': (_request: HttpRequest, params) => {
        restores.push(params.id ?? '');
        return { restored: fresh };
      },
    }),
  });
  renderWithApi(<DemoCard backend={RUNNING} onOpen={vi.fn()} onGuide={vi.fn()} />, api);
  const button = screen.getByRole('button', { name: 'Reset demo' });
  await waitFor(() => { expect(button).toBeEnabled(); });
  fireEvent.click(button);
  expect(await screen.findByText(/Restored "Fresh demo"/)).toBeInTheDocument();
  expect(restores).toEqual(['snap-1']);
});

it('AC-11: a stopped demo cannot be reset yet', () => {
  renderWithApi(<DemoCard backend={STOPPED} onOpen={vi.fn()} onGuide={vi.fn()} />, makeApi());
  expect(screen.getByRole('button', { name: 'Reset demo' })).toBeDisabled();
  expect(screen.getByText('Start the demo to reset it.')).toBeInTheDocument();
});

it('AC-11: a running demo without "Fresh demo" gets one saved', async () => {
  const saved: unknown[] = [];
  const api = makeApi({
    admin: adminRoutes({
      'GET /snapshots': () => ({ snapshots: [] }),
      'POST /snapshots': (request: HttpRequest) => {
        saved.push(JSON.parse(request.body ?? '{}'));
        return reply(fresh, 201);
      },
    }),
  });
  renderWithApi(<DemoCard backend={RUNNING} onOpen={vi.fn()} onGuide={vi.fn()} />, api);
  await waitFor(() => { expect(saved).toEqual([{ name: DEMO_SNAPSHOT }]); });
});

it('AC-11: createDemo makes, starts and snapshots the demo in the picked folder', async () => {
  const api = makeApi({
    pickNewFolder: () => Promise.resolve({ path: '/work/demo', empty: true, hasBackend: false }),
    createBackend: () => Promise.resolve({ ...STOPPED, path: '/work/demo' }),
    startBackend: () => Promise.resolve({ ...RUNNING, path: '/work/demo' }),
    admin: adminRoutes({ 'GET /snapshots': () => ({ snapshots: [] }), 'POST /snapshots': () => fresh }),
  });
  const made = await createDemo(api);
  expect(made?.state).toBe('running');
  expect(api.createBackend).toHaveBeenCalledWith('/work/demo', 'Shop API demo', 'shop-demo', null);
  expect(api.startBackend).toHaveBeenCalledWith('/work/demo', null);
  expect(demoPaths().has('/work/demo')).toBe(true);
});

it('AC-11: createDemo stops when the picker closes and refuses a folder in use', async () => {
  expect(await createDemo(makeApi())).toBeNull();
  const busy = makeApi({ pickNewFolder: () => Promise.resolve({ path: '/work/full', empty: false, hasBackend: false }) });
  await expect(createDemo(busy)).rejects.toThrow('Choose an empty folder for the demo.');
});

it('AC-11: createDemo uses the shop-api-demo folder on the web', async () => {
  const api = makeApi({
    capabilities: WEB_CAPABILITIES,
    createBackend: () => Promise.resolve({ ...RUNNING, path: 'shop-api-demo' }),
    admin: adminRoutes({ 'GET /snapshots': () => ({ snapshots: [fresh] }) }),
  });
  await createDemo(api);
  expect(api.createBackend).toHaveBeenCalledWith('shop-api-demo', 'Shop API demo', 'shop-demo', null);
  expect(api.startBackend).not.toHaveBeenCalled();
});
