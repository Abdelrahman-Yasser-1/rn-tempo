import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { makeApi, renderWithApi, RUNNING } from '../test/fakeApi';
import { HOME } from './projectStore';
import { TitleBar } from './TitleBar';

const props = {
  openProjects: [HOME, RUNNING.path],
  activeProject: RUNNING.path,
  onActivate: vi.fn(),
  onClose: vi.fn(),
  onReorder: vi.fn(),
  onCreate: vi.fn(),
  onOpen: vi.fn(),
  onSelect: vi.fn(),
  canManage: () => true,
  canCreate: true,
};
describe('Studio title bar', () => {
  it('AC-1 shows engine-assigned ports and stops one project', async () => {
    const api = makeApi();
    renderWithApi(<TitleBar {...props} backends={[RUNNING]} />, api);
    expect(screen.queryByRole('button', { name: 'Close Home' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Running · 1' }));
    const manager = screen.getByRole('dialog', { name: 'Running projects' });
    expect(within(manager).getByText(':8556')).toBeInTheDocument();
    await userEvent.click(within(manager).getByRole('button', { name: 'Stop shop' }));
    await waitFor(() => {
      expect(api.stopBackend).toHaveBeenCalledWith(RUNNING.path);
    });
  });
  it('AC-2 stops all running projects and reports failures', async () => {
    const api = makeApi({ stopBackend: () => Promise.reject(new Error('Engine unavailable')) });
    renderWithApi(
      <TitleBar
        {...props}
        backends={[RUNNING, { ...RUNNING, path: '/b', name: 'blog', port: 9001 }]}
      />,
      api,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Running · 2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Stop all' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Engine unavailable');
    expect(api.stopBackend).toHaveBeenCalledWith('/b');
    expect(api.stopBackend).toHaveBeenCalledWith(RUNNING.path);
  });
  it('AC-3 explains an empty manager and restores trigger focus on Escape', async () => {
    renderWithApi(<TitleBar {...props} backends={[]} />, makeApi());
    const button = screen.getByRole('button', { name: 'Running · 0' });
    await userEvent.click(button);
    expect(screen.getByText('No running projects')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button).toHaveFocus();
  });
});
