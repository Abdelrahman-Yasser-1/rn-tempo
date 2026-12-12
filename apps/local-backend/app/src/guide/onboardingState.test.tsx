import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import type { RequestEvent } from '../api/types';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { Onboarding } from './Onboarding';
import { callLine, preferredFramework, readOnboarding, saveOnboarding, setupBackend, showsOnboarding, type OnboardingState } from './onboardingState';

beforeEach(() => {
  localStorage.clear();
});

const state = (change: Partial<OnboardingState> = {}): OnboardingState => ({ step: 0, done: false, framework: null, ...change });
const handlers = () => ({ onCreate: vi.fn(), onOpenFolder: vi.fn(), onShowMe: vi.fn() });

it('AC-12: setup opens by itself only on a first run and stays until Finish or Skip', () => {
  expect(showsOnboarding(null, [])).toBe(true);
  expect(showsOnboarding(null, [STOPPED])).toBe(false);
  expect(showsOnboarding(null, undefined)).toBe(false);
  expect(showsOnboarding(state({ step: 3 }), [STOPPED])).toBe(true);
  expect(showsOnboarding(state({ done: true }), [])).toBe(false);
});

it('AC-12: keeps the step and framework, and ignores what it does not know', () => {
  expect(readOnboarding()).toBeNull();
  saveOnboarding({ step: 2, framework: 'flutter' });
  expect(readOnboarding()).toEqual({ step: 2, done: false, framework: 'flutter' });
  expect(preferredFramework()).toBe('flutter');
  localStorage.setItem('mockyard.onboarding', JSON.stringify({ step: 40, framework: 'cobol' }));
  expect(readOnboarding()).toEqual({ step: 4, done: false, framework: null });
});

it('AC-12: works with a running backend first and names a call by its path', () => {
  expect(setupBackend([STOPPED, { ...RUNNING, path: '/work/two' }])?.path).toBe('/work/two');
  expect(callLine('GET', 'https://localhost:8556/api/v1/products?q=a')).toBe('GET /api/v1/products');
});

it('AC-12: the sample project is the recommended start and moves on to the framework', async () => {
  const api = makeApi({
    pickNewFolder: () => Promise.resolve({ path: '/work/demo', empty: true, hasBackend: false }),
    createBackend: () => Promise.resolve({ ...RUNNING, path: '/work/demo' }),
    admin: adminRoutes({ 'GET /snapshots': () => ({ snapshots: [] }), 'POST /snapshots': () => ({}) }),
  });
  renderWithApi(<Onboarding state={state()} backends={[]} canCreate {...handlers()} />, api);
  expect(screen.getByText('Step 1 of 5: Welcome')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Start with a sample project (recommended)' }));
  await waitFor(() => { expect(readOnboarding()?.step).toBe(1); });
  expect(api.createBackend).toHaveBeenCalledWith('/work/demo', 'Shop API demo', 'shop-demo', null);
});

it('AC-12: Create my own opens New backend and Skip ends setup', () => {
  const calls = handlers();
  renderWithApi(<Onboarding state={state()} backends={[]} canCreate {...calls} />, makeApi());
  fireEvent.click(screen.getByRole('button', { name: 'Create my own' }));
  expect(calls.onCreate).toHaveBeenCalled();
  expect(readOnboarding()?.step).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: 'Skip setup' }));
  expect(readOnboarding()?.done).toBe(true);
});

it('AC-12: the framework choice is saved for Connect', () => {
  renderWithApi(<Onboarding state={state({ step: 1 })} backends={[STOPPED]} canCreate {...handlers()} />, makeApi());
  fireEvent.click(screen.getByRole('radio', { name: 'Android' }));
  expect(preferredFramework()).toBe('kotlin');
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(readOnboarding()?.step).toBe(2);
});

it('AC-12: Connect shows the chosen snippet and celebrates the first request', async () => {
  saveOnboarding({ step: 3, framework: 'flutter' });
  let push: ((event: RequestEvent) => void) | undefined;
  const api = makeApi({
    onRequest: (handler: (event: RequestEvent) => void) => { push = handler; return Promise.resolve(() => undefined); },
    admin: adminRoutes({ 'GET /definition': () => ({ endpoints: [] }) }),
  });
  renderWithApi(<Onboarding state={state({ step: 3, framework: 'flutter' })} backends={[RUNNING]} canCreate {...handlers()} />, api);
  expect(screen.getByRole('combobox', { name: 'Framework' })).toHaveValue('flutter');
  expect(await screen.findByText('Waiting for the first request from your app…')).toBeInTheDocument();
  await waitFor(() => { expect(push).toBeDefined(); });
  act(() => {
    push?.({ backend: RUNNING.path, entry: { id: 1, at: new Date(Date.now() + 1000).toISOString(), method: 'GET', url: 'https://localhost:8556/api/v1/products', status: 200, ms: 3 } as RequestEvent['entry'] });
  });
  expect(await screen.findByText('Your app just called GET /api/v1/products.')).toBeInTheDocument();
});

it('AC-12: Next steps offers the tour once and finishes', () => {
  const calls = handlers();
  renderWithApi(<Onboarding state={state({ step: 4 })} backends={[RUNNING]} canCreate {...calls} />, makeApi());
  fireEvent.click(screen.getByRole('button', { name: 'Take the Mocks tour' }));
  expect(calls.onShowMe).toHaveBeenCalledWith({ page: 'endpoints', place: 'mocks' });
  expect(readOnboarding()?.done).toBe(true);
});

it('AC-12: steps that need a backend send the person back to Welcome', () => {
  renderWithApi(<Onboarding state={state({ step: 3 })} backends={[]} canCreate {...handlers()} />, makeApi());
  fireEvent.click(screen.getByRole('button', { name: 'Back to Welcome' }));
  expect(readOnboarding()?.step).toBe(0);
});
