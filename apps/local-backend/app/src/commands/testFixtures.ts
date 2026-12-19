import { vi } from 'vitest';
import type { CommandActions, CommandContext } from './registry';
/** The existing command tests describe the macOS map; registry.test checks every platform. */
export const context: CommandContext = {
  platform: 'macos',
  name: 'shop',
  hasProject: true,
  running: false,
  starting: false,
  busy: false,
  canCreate: true,
  canManage: true,
  hasDocs: true,
  desktop: false,
  modalOpen: false,
  anyRunning: false,
  availablePlaces: ['mocks', 'content', 'traffic', 'settings'],
};
export function makeActions(): CommandActions {
  return {
    create: vi.fn(),
    open: vi.fn(),
    home: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    restart: vi.fn(),
    connect: vi.fn(),
    share: vi.fn(),
    copyAddress: vi.fn(),
    reveal: vi.fn(),
    stopAll: vi.fn(),
    activate: vi.fn(),
    place: vi.fn(),
    area: vi.fn(),
    toggleSidebar: vi.fn(),
    environment: vi.fn(),
    theme: vi.fn(),
    search: vi.fn(),
    docs: vi.fn(),
    shortcuts: vi.fn(),
    help: vi.fn(),
  };
}
export const projects = [{ path: '/work/shop', name: 'shop' }];
