import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createTauriTransport } from '../api/tauri';
import type { TauriDeps } from '../api/tauri';
import { makeApi } from '../test/fakeApi';
import { buildMenu } from './menu';
import type { MenuModel } from './menu';
import { createRegistry } from './registry';
import { useNativeMenu } from './useNativeMenu';
import { context, makeActions, projects } from './testFixtures';

const commands = createRegistry(makeActions(), projects, context);
const model = buildMenu(commands, { ...context, desktop: true });
describe('native menu synchronization', () => {
  it('AC-1 transport sends the model and decodes command events without touching the tray', async () => {
    const invoke: TauriDeps['invoke'] = vi.fn(() => Promise.resolve(undefined as never));
    let event: ((value: { payload: string }) => void) | undefined;
    const listen: TauriDeps['listen'] = vi.fn((_name, handler) => {
      event = handler as (value: { payload: string }) => void;
      return Promise.resolve(vi.fn());
    });
    const api = createTauriTransport({ invoke, listen });
    const run = vi.fn();
    await api.onMenuCommand?.(run);
    await api.setMenu?.(model);
    expect(invoke).toHaveBeenCalledWith('set_menu', { model });
    expect(listen).toHaveBeenCalledWith('menu://command', expect.any(Function));
    event?.({ payload: 'backend:new' });
    expect(run).toHaveBeenCalledWith('backend:new');
  });
  it('AC-2 installs after listening, updates enabled state, uses latest callback and unlistens', async () => {
    let event: ((id: string) => void) | undefined;
    const unlisten = vi.fn();
    const setMenu = vi.fn<(model: MenuModel) => Promise<void>>(() => Promise.resolve());
    const api = makeApi({
      setMenu,
      onMenuCommand: (handler) => {
        event = handler;
        return Promise.resolve(unlisten);
      },
    });
    const run = vi.fn();
    const latest = vi.fn();
    const error = vi.fn();
    const view = renderHook(({ current, handler }) => useNativeMenu(api, current, handler, error), {
      initialProps: { current: model, handler: run },
    });
    await waitFor(() => {
      expect(view.result.current).toBe(true);
    });
    view.rerender({
      current: buildMenu(commands, { ...context, desktop: true, running: true }),
      handler: latest,
    });
    await waitFor(() => {
      expect(setMenu).toHaveBeenCalledTimes(2);
    });
    act(() => {
      event?.('backend:start-stop');
    });
    expect(latest).toHaveBeenCalledWith('backend:start-stop');
    expect(run).not.toHaveBeenCalled();
    const backend = setMenu.mock.calls[1]?.[0].find((entry) => entry.id === 'Backend');
    expect(backend?.children?.find((entry) => entry.id === 'backend:restart')?.enabled).toBe(true);
    view.unmount();
    expect(unlisten).toHaveBeenCalledOnce();
    expect(error).not.toHaveBeenCalled();
  });
  it('AC-3 handles subscription resolving after unmount and reports installation failures', async () => {
    let resolve: ((cleanup: () => void) => void) | undefined;
    const cleanup = vi.fn();
    const api = makeApi({
      setMenu: vi.fn(),
      onMenuCommand: () =>
        new Promise((done) => {
          resolve = done;
        }),
    });
    const view = renderHook(() => useNativeMenu(api, model, vi.fn(), vi.fn()));
    view.unmount();
    await act(async () => {
      resolve?.(cleanup);
      await Promise.resolve();
    });
    expect(cleanup).toHaveBeenCalledOnce();
    expect(api.setMenu).not.toHaveBeenCalled();
    const error = vi.fn();
    const failed = makeApi({
      setMenu: () => Promise.reject(new Error('menu denied')),
      onMenuCommand: () => Promise.resolve(vi.fn()),
    });
    const next = renderHook(() => useNativeMenu(failed, model, vi.fn(), error));
    await waitFor(() => {
      expect(error).toHaveBeenCalledWith(expect.objectContaining({ message: 'menu denied' }));
    });
    expect(next.result.current).toBe(false);
  });
});

it('AC-4 queues state updates and retains native ownership if a later update fails', async () => {
  let finish: (() => void) | undefined;
  const setMenu = vi
    .fn<(model: MenuModel) => Promise<void>>()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('update failed'));
  const api = makeApi({ setMenu, onMenuCommand: () => Promise.resolve(vi.fn()) });
  const error = vi.fn();
  const view = renderHook(({ current }) => useNativeMenu(api, current, vi.fn(), error), {
    initialProps: { current: model },
  });
  await waitFor(() => {
    expect(setMenu).toHaveBeenCalledOnce();
  });
  const running = buildMenu(commands, { ...context, desktop: true, running: true });
  view.rerender({ current: running });
  expect(setMenu).toHaveBeenCalledOnce();
  await act(async () => {
    finish?.();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(view.result.current).toBe(true);
  });
  expect(setMenu).toHaveBeenLastCalledWith(running);
  view.rerender({ current: model });
  await waitFor(() => {
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ message: 'update failed' }));
  });
  expect(view.result.current).toBe(true);
});
