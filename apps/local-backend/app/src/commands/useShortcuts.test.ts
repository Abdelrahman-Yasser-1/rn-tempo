import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createRegistry } from './registry';
import { buildMenu, menuCommandIds } from './menu';
import { installShortcuts, useShortcuts } from './useShortcuts';
import { context, makeActions, projects } from './testFixtures';

const commands = createRegistry(makeActions(), projects);
describe('registry keyboard handling', () => {
  it('AC-1 resolves modifiers, every old layout shortcut and both palettes, then removes listeners', () => {
    const run = vi.fn();
    const cleanup = installShortcuts(commands, run);
    for (let index = 1; index <= 9; index++) {
      fireEvent.keyDown(document, { key: String(index), metaKey: true });
      expect(run).toHaveBeenLastCalledWith(`project.switch.${index}`);
    }
    for (const [key, altKey, shiftKey, id] of [
      ['b', false, false, 'layout.sidebar'],
      ['b', true, false, 'layout.right'],
      ['j', false, false, 'layout.drawer'],
      ['w', false, false, 'tab.close'],
      ['k', false, false, 'search'],
      ['p', false, true, 'palette'],
      ['/', false, false, 'shortcuts'],
    ] as const) {
      fireEvent.keyDown(document, { key, ctrlKey: true, altKey, shiftKey });
      expect(run).toHaveBeenLastCalledWith(id);
    }
    fireEvent.keyDown(document, { key: '∫', code: 'KeyB', metaKey: true, altKey: true });
    expect(run).toHaveBeenLastCalledWith('layout.right');
    cleanup();
    run.mockClear();
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    expect(run).not.toHaveBeenCalled();
  });
  it('AC-2 ignores native-owned keys without allowing a local tab handler to also act', () => {
    const run = vi.fn();
    const local = vi.fn();
    const cleanup = installShortcuts(commands, run, menuCommandIds(buildMenu(commands, context)));
    document.addEventListener('keydown', local);
    fireEvent.keyDown(document, { key: 'w', metaKey: true });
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
