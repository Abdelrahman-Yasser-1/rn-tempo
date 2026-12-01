import { vi } from 'vitest';
import { HOME } from '../signal/legacyCommands';
import type { CommandActions, CommandContext } from './registry';

export const context: CommandContext = {
  activeProject: '/work/shop',
  projects: [HOME, '/work/shop'],
  hasProject: true,
  running: false,
  starting: false,
  busy: false,
  canCreate: true,
  canManage: true,
  hasDocs: true,
  desktop: false,
  modalOpen: false,
  selectionCount: 0,
  tabKind: 'section',
};
export function makeActions(): CommandActions {
  return {
    create: vi.fn(),
    open: vi.fn(),
    close: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    reload: vi.fn(),
    activate: vi.fn(),
    section: vi.fn(),
    toggle: vi.fn(),
    theme: vi.fn(),
    search: vi.fn(),
    palette: vi.fn(),
    shortcuts: vi.fn(),
    docs: vi.fn(),
  };
}
export const projects = [
  { path: HOME, name: 'Home' },
  { path: '/work/shop', name: 'shop' },
];
