import { fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HOME } from './projectStore';
import { installStudioShortcuts } from './shortcuts';

describe('temporary Studio keyboard map', () => {
  it('AC-1 maps all nine project positions and removes listeners on cleanup', () => {
    const actions = {
      projects: [HOME, ...Array.from({ length: 8 }, (_, index) => `/work/${index}`)],
      activeProject: HOME,
      activate: vi.fn(),
      close: vi.fn(),
      toggle: vi.fn(),
      search: vi.fn(),
    };
    const cleanup = installStudioShortcuts(actions);
    for (let index = 0; index < 9; index++) {
      fireEvent.keyDown(document, { key: String(index + 1), metaKey: true });
      expect(actions.activate).toHaveBeenLastCalledWith(actions.projects[index]);
    }
    cleanup();
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    expect(actions.search).not.toHaveBeenCalled();
  });
  it('AC-2 leaves dialogs and unmodified or shifted keys alone', () => {
    const actions = {
      projects: [HOME],
      activeProject: HOME,
      activate: vi.fn(),
      close: vi.fn(),
      toggle: vi.fn(),
      search: vi.fn(),
    };
    const cleanup = installStudioShortcuts(actions);
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.tabIndex = 0;
    document.body.append(dialog);
    dialog.focus();
    fireEvent.keyDown(dialog, { key: 'k', metaKey: true });
    dialog.remove();
    fireEvent.keyDown(document, { key: 'k' });
    fireEvent.keyDown(document, { key: 'k', metaKey: true, shiftKey: true });
    expect(actions.search).not.toHaveBeenCalled();
    cleanup();
  });
});
