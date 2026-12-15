import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createRegistry } from './registry';
import { buildMenu, menuCommandIds } from './menu';
import { installShortcuts, matchesShortcut, useShortcuts } from './useShortcuts';
import { context, makeActions, projects } from './testFixtures';

const commands = createRegistry(makeActions(), projects, context);
describe('registry keyboard handling', () => {
  it('AC-1 dispatches Signal shortcuts', () => {
    const run = vi.fn();
    const cleanup = installShortcuts(commands, run, new Set(), 'macos');
    for (const [key, id] of [
      ['1', 'go:home'],
      ['2', 'go:runner'],
      ['3', 'go:mocks'],
      ['4', 'go:content'],
      ['5', 'go:agents'],
      ['6', 'go:share'],
      ['7', 'go:traffic'],
      ['8', 'go:settings'],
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
    const cleanup = installShortcuts(
      commands,
      run,
      menuCommandIds(buildMenu(commands, context)),
      'macos',
    );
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
  it('AC-5 matches ⌘ on macOS and Ctrl alone on Windows and Linux (T17.C16)', () => {
    const key = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init);
    expect(matchesShortcut(key({ key: 'k', metaKey: true }), { key: 'k' }, 'macos')).toBe(true);
    expect(matchesShortcut(key({ key: 'k', ctrlKey: true }), { key: 'k' }, 'macos')).toBe(false);
    expect(
      matchesShortcut(
        key({ key: 's', metaKey: true, ctrlKey: true }),
        { key: 's', control: true },
        'macos',
      ),
    ).toBe(true);
    for (const platform of ['windows', 'linux'] as const) {
      expect(matchesShortcut(key({ key: 'k', ctrlKey: true }), { key: 'k' }, platform)).toBe(true);
      expect(matchesShortcut(key({ key: 'k', metaKey: true }), { key: 'k' }, platform)).toBe(false);
      expect(
        matchesShortcut(key({ key: 'k', metaKey: true, ctrlKey: true }), { key: 'k' }, platform),
      ).toBe(false);
    }
    const run = vi.fn();
    const linux = createRegistry(makeActions(), projects, { ...context, platform: 'linux' });
    const cleanup = installShortcuts(linux, run, new Set(), 'linux');
    fireEvent.keyDown(document, { key: 'b', ctrlKey: true });
    expect(run).toHaveBeenLastCalledWith('view:toggle-sidebar');
    cleanup();
  });
});
