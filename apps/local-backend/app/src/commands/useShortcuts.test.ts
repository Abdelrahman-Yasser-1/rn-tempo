import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createRegistry } from './registry';
import { buildMenu, menuCommandIds } from './menu';
import { installShortcuts, useShortcuts } from './useShortcuts';
import { context, makeActions, projects } from './testFixtures';

const commands = createRegistry(makeActions(), projects, context);
describe('registry keyboard handling', () => {
  it('AC-1 dispatches Signal shortcuts', () => {
    const run = vi.fn();
    const cleanup = installShortcuts(commands, run);
    for (const [key, id] of [
      ['0', 'go:home'],
      ['1', 'go:endpoints'],
      ['3', 'go:data'],
      ['4', 'go:traffic'],
      ['5', 'go:settings'],
      ['k', 'app:search'],
    ]) {
      fireEvent.keyDown(document, { key, metaKey: true });
      expect(run).toHaveBeenLastCalledWith(id);
    }
    fireEvent.keyDown(document, { key: 's', ctrlKey: true, metaKey: true });
    expect(run).toHaveBeenLastCalledWith('view:toggle-sidebar');
    fireEvent.keyDown(document, { key: 's', metaKey: true, shiftKey: true });
    expect(run).toHaveBeenLastCalledWith('backend:start-stop');
    cleanup();
  });
  it('AC-2 ignores native-owned keys without allowing a local tab handler to also act', () => {
    const run = vi.fn();
    const local = vi.fn();
    const cleanup = installShortcuts(commands, run, menuCommandIds(buildMenu(commands, context)));
    document.addEventListener('keydown', local);
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    expect(run).not.toHaveBeenCalled();
    expect(local).not.toHaveBeenCalled();
    document.removeEventListener('keydown', local);
    cleanup();
  });
  it('AC-3 yields to dialogs, IME, repeated, prevented and unrelated keys', () => {
    const run = vi.fn();
    const cleanup = installShortcuts(commands, run);
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.tabIndex = 0;
    document.body.append(dialog);
    dialog.focus();
    fireEvent.keyDown(dialog, { key: 'k', metaKey: true });
    dialog.remove();
    fireEvent.keyDown(document, { key: 'k' });
    fireEvent.keyDown(document, { key: 'k', metaKey: true, shiftKey: true });
    fireEvent.keyDown(document, { key: 'k', metaKey: true, isComposing: true });
    fireEvent.keyDown(document, { key: 'k', metaKey: true, repeat: true });
    expect(run).not.toHaveBeenCalled();
    cleanup();
  });
  it('AC-4 hook updates its action closure and cleans up on unmount', () => {
    const run = vi.fn();
    const next = vi.fn();
    const view = renderHook(
      ({ action }) => {
        useShortcuts(commands, action);
      },
      { initialProps: { action: run } },
    );
    view.rerender({ action: next });
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    expect(next).toHaveBeenCalledOnce();
    expect(run).not.toHaveBeenCalled();
    view.unmount();
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    expect(next).toHaveBeenCalledOnce();
  });
});
