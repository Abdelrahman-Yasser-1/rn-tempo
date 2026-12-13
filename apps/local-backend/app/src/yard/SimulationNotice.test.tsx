import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { HttpRequest } from '../api/types';
import { ToastProvider } from '../components';
import { adminRoutes, makeApi, renderWithApi, RUNNING } from '../test/fakeApi';
import { saveSignalState, signalReducer, initialSignalState } from './signalStore';
import { SimulationNotice } from './SimulationNotice';
import { Window } from './Window';

function settings(initial: { network: Record<string, unknown>; faults: Record<string, unknown> }) {
  const state = { ...initial };
  const puts: HttpRequest[] = [];
  const admin = adminRoutes({
    'GET /settings/network': () => state.network,
    'GET /settings/faults': () => state.faults,
    'PUT /settings/network': (request) => (puts.push(request), (state.network = JSON.parse(request.body ?? '{}') as Record<string, unknown>)),
    'PUT /settings/faults': (request) => (puts.push(request), (state.faults = JSON.parse(request.body ?? '{}') as Record<string, unknown>)),
    'GET /definition': () => ({ name: 'shop', ...state.network, ...state.faults, endpoints: [] }),
    'GET /stats': () => ({}),
  });
  return { admin, puts };
}
const SIMULATED = { network: { network: { preset: '3g-slow' }, testMode: true }, faults: { faults: { failureRate: 0.05 }, cors: { origins: '*' } } };
const body = (request: HttpRequest | undefined) => JSON.parse(request?.body ?? '{}') as unknown;

describe('the simulation notice (T17.D4, S3 and X5)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('AC-D4-14: says what is simulated, and Turn off keeps test mode and CORS, with Undo', async () => {
    const { admin, puts } = settings(SIMULATED);
    const onOpen = vi.fn();
    renderWithApi(
      <ToastProvider label="Notices" dismissLabel="Dismiss">
        <SimulationNotice backend={RUNNING} canManage onOpen={onOpen} />
      </ToastProvider>,
      makeApi({ admin }),
    );
    const notice = await screen.findByRole('status', { name: 'Simulation' });
    expect(notice).toHaveTextContent('Simulating: Slow 3G · 5% server errors (500). Test mode is on, so a request gets these only when it asks for them.');
    expect(within(notice).queryByRole('button', { name: /hide|dismiss/i })).toBeNull();
    await userEvent.click(within(notice).getByRole('button', { name: 'Open Simulate' }));
    expect(onOpen).toHaveBeenCalled();
    await userEvent.click(within(notice).getByRole('button', { name: 'Turn off' }));
    await waitFor(() => {
      expect(screen.queryByRole('status', { name: 'Simulation' })).toBeNull();
    });
    expect(puts.map((request) => [request.path, body(request)])).toEqual([
      ['/settings/network', { testMode: true }],
      ['/settings/faults', { cors: { origins: '*' } }],
    ]);
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('status', { name: 'Simulation' })).toHaveTextContent('Slow 3G');
    expect(body(puts[3])).toEqual(SIMULATED.faults);
  });

  it('AC-D4-14: shows nothing when nothing is simulated, and no Turn off below admin', async () => {
    const quiet = settings({ network: { testMode: true }, faults: {} });
    const { unmount } = renderWithApi(<ToastProvider label="Notices" dismissLabel="Dismiss"><SimulationNotice backend={RUNNING} canManage onOpen={vi.fn()} /></ToastProvider>, makeApi({ admin: quiet.admin }));
    await waitFor(() => {
      expect(quiet.admin).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByRole('status', { name: 'Simulation' })).toBeNull();
    unmount();
    const { admin } = settings({ network: {}, faults: { faults: { offline: true } } });
    renderWithApi(<ToastProvider label="Notices" dismissLabel="Dismiss"><SimulationNotice backend={RUNNING} canManage={false} onOpen={vi.fn()} /></ToastProvider>, makeApi({ admin }));
    const notice = await screen.findByRole('status', { name: 'Simulation' });
    expect(notice).toHaveTextContent('Simulating: Offline. Every request from your app is affected.');
    expect(within(notice).queryByRole('button', { name: 'Turn off' })).toBeNull();
  });

  it('AC-D4-14: shows on every place of the backend, and Open Simulate opens that section of Settings', async () => {
    const { admin } = settings(SIMULATED);
    saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: RUNNING.path, place: 'traffic' }));
    renderWithApi(<Window />, makeApi({ admin, listBackends: () => Promise.resolve([RUNNING]) }));
    const notice = await screen.findByRole('status', { name: 'Simulation' });
    await userEvent.click(within(notice).getByRole('button', { name: 'Open Simulate' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Simulate' })).toHaveAttribute('aria-current', 'page');
    expect(await within(screen.getByRole('region', { name: 'Simulate' })).findByRole('switch', { name: 'Simulation' })).toBeChecked();
    expect(screen.getByRole('status', { name: 'Simulation' })).toBeInTheDocument();
  });
});
