import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeApi, renderWithApi, STOPPED } from '../test/fakeApi';
import { Header } from './Header';
import { useStudioTheme } from '../commands/useStudioTheme';

function ThemedHeader(props: Omit<Parameters<typeof Header>[0], 'tone' | 'onToggleTheme'>) {
  const theme = useStudioTheme();
  return <Header {...props} tone={theme.tone} onToggleTheme={theme.toggleTheme} />;
}

describe('Studio header', () => {
  it('AC-1 calls search, shows a keyboard-accessible Share reason and remembers the root theme', async () => {
    const search = vi.fn();
    const api = makeApi();
    const mounted = renderWithApi(
      <ThemedHeader
        backend={STOPPED}
        backends={[STOPPED]}
        onSelect={vi.fn()}
        onBack={vi.fn()}
        onForward={vi.fn()}
        canBack={false}
        canForward={false}
        canManage
        onSearch={search}
      />,
      api,
    );
    await userEvent.click(screen.getByRole('button', { name: /Search/ }));
    expect(search).toHaveBeenCalledOnce();
    const share = screen.getByRole('button', { name: 'Share' });
    expect(share).toBeDisabled();
    await userEvent.tab();
    expect(screen.getByRole('tooltip')).toHaveTextContent('coming in a later release');
    await userEvent.click(screen.getByRole('button', { name: 'Toggle theme' }));
    expect(document.documentElement.dataset.tone).toBe('dark');
    expect(localStorage.getItem('studio.theme.v1')).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: 'Start project' }));
    await waitFor(() => {
      expect(api.startBackend).toHaveBeenCalledWith(STOPPED.path, null);
    });
    mounted.unmount();
    renderWithApi(
      <ThemedHeader
        backend={STOPPED}
        backends={[STOPPED]}
        onSelect={vi.fn()}
        onBack={vi.fn()}
        onForward={vi.fn()}
        canBack={false}
        canForward={false}
        canManage
        onSearch={search}
      />,
      api,
    );
    expect(screen.getByRole('button', { name: 'Toggle theme' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
