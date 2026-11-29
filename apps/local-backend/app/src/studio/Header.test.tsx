import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeApi, renderWithApi, STOPPED } from '../test/fakeApi';
import { Header } from './Header';
import { useStudioTheme } from '../commands/useStudioTheme';

function ThemedHeader(props: Omit<Parameters<typeof Header>[0], 'theme' | 'onTheme'>) {
  const theme = useStudioTheme();
  return <Header {...props} theme={theme.theme} onTheme={theme.setTheme} />;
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
    expect(screen.getByRole('combobox', { name: 'Appearance' })).toHaveValue('system');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Appearance' }), 'dark');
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
    expect(screen.getByRole('combobox', { name: 'Appearance' })).toHaveValue('dark');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Appearance' }), 'light');
    expect(document.documentElement.dataset.tone).toBe('light');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Appearance' }), 'system');
    expect(localStorage.getItem('studio.theme.v1')).toBeNull();
  });
});

it('AC-2 System follows OS changes while explicit appearance overrides them', async () => {
  localStorage.clear();
  const listeners = new Set<() => void>();
  const media = {
    matches: true,
    addEventListener: (_: string, callback: () => void) => {
      listeners.add(callback);
    },
    removeEventListener: (_: string, callback: () => void) => {
      listeners.delete(callback);
    },
  };
  vi.stubGlobal('matchMedia', () => media);
  try {
    const { act } = await import('@testing-library/react');
    const view = renderWithApi(
      <ThemedHeader
        backends={[]}
        onSelect={vi.fn()}
        onBack={vi.fn()}
        onForward={vi.fn()}
        canBack={false}
        canForward={false}
        canManage={false}
        onSearch={vi.fn()}
      />,
      makeApi(),
    );
    expect(screen.getByRole('combobox', { name: 'Appearance' })).toHaveValue('system');
    expect(document.documentElement.dataset.tone).toBe('dark');
    act(() => {
      media.matches = false;
      listeners.forEach((callback) => {
        callback();
      });
    });
    expect(document.documentElement.dataset.tone).toBe('light');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Appearance' }), 'dark');
    act(() => {
      media.matches = true;
      listeners.forEach((callback) => {
        callback();
      });
    });
    act(() => {
      media.matches = false;
      listeners.forEach((callback) => {
        callback();
      });
    });
    expect(document.documentElement.dataset.tone).toBe('dark');
    expect(screen.getByRole('combobox', { name: 'Appearance' })).toHaveValue('dark');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Appearance' }), 'system');
    expect(document.documentElement.dataset.tone).toBe('light');
    view.unmount();
    expect(listeners.size).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});
