import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WEB_CAPABILITIES, type WebSession } from '../api/client';
import { Media } from '../tabs/Media';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';

import { App } from './App';
import { WebGate } from './WebGate';

const webApi = (overrides: Parameters<typeof makeApi>[0] = {}) =>
  makeApi({ capabilities: WEB_CAPABILITIES, ...overrides });

beforeEach(() => {
  localStorage.clear();
});

describe('web mode rendering (AC-LP-1)', () => {
  it('tells the browser user to pick files instead of dropping them', async () => {
    renderWithApi(
      <Media backend={RUNNING} />,
      webApi({
        admin: adminRoutes({
          'GET /media': () => ({ items: [], total: 0, skip: 0, limit: 60 }),
          'GET /media/usage': () => ({ files: 0, bytes: 0, maxBytes: 1 }),
        }),
      }),
    );
    expect(await screen.findByText(/Choose Upload files/)).toBeInTheDocument();
    expect(screen.queryByText(/Drop files anywhere/)).toBeNull();
  });

  it('creates a backend by name inside the backends directory, with no folder dialog', async () => {
    const created = { ...STOPPED, path: 'my-shop', name: 'My Shop' };
    const api = webApi({ createBackend: () => Promise.resolve(created) });
    renderWithApi(<App />, api);
    await userEvent.click(
      screen.getAllByRole('button', {
        name: 'New backend',
      })[0] as HTMLButtonElement,
    );
    const dialog = screen.getByRole('dialog', { name: 'New backend' });
    expect(within(dialog).queryByRole('button', { name: /Choose folder/ })).toBeNull();
    expect(within(dialog).getByText(/backends directory/)).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('Name'), 'My Shop');
    expect(within(dialog).getByText('my-shop')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('radio', { name: /Blank/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create backend' }));
    await waitFor(() => {
      expect(api.createBackend).toHaveBeenCalledWith('my-shop', 'My Shop', 'empty', null);
    });
    expect(api.pickNewFolder).not.toHaveBeenCalled();
  });

  it('opens a folder of the backends directory from a list, not from a folder dialog', async () => {
    const opened = { ...STOPPED, path: 'old', name: 'old' };
    const api = webApi({
      listUnlisted: () => Promise.resolve(['old']),
      openNamed: () => Promise.resolve(opened),
    });
    renderWithApi(<App />, api);
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Open folder' })[0] as HTMLButtonElement,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Open old' }));
    await waitFor(() => {
      expect(api.openNamed).toHaveBeenCalledWith('old');
    });
    expect(api.openBackend).not.toHaveBeenCalled();
  });
});

function session(overrides: Partial<WebSession> = {}): WebSession & { expire: () => void } {
  let expired: () => void = () => undefined;
  return {
    check: () => Promise.resolve(false),
    login: () => Promise.resolve(),
    logout: () => Promise.resolve(),
    onExpired: (handler) => {
      expired = handler;
      return () => undefined;
    },
    expire: () => {
      expired();
    },
    ...overrides,
  };
}

describe('the sign-in (AC-LP-1)', () => {
  it('shows the dashboard at once in the desktop shell', () => {
    render(
      <WebGate session={null}>
        <p>dashboard</p>
      </WebGate>,
    );
    expect(screen.getByText('dashboard')).toBeInTheDocument();
  });

  it('asks for the code, sends it in the body, and shows the dashboard after it is accepted', async () => {
    const login = vi.fn(() => Promise.resolve());
    render(
      <WebGate session={session({ login })}>
        <p>dashboard</p>
      </WebGate>,
    );
    await userEvent.type(await screen.findByLabelText('Login code'), 'ABCDE-FGHJK');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('dashboard')).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith('ABCDE-FGHJK');
    expect(window.location.href).not.toContain('ABCDE');
  });

  it('shows the server message for a wrong or used code', async () => {
    render(
      <WebGate
        session={session({
          login: () => Promise.reject(new Error('That code is wrong, used or expired.')),
        })}
      >
        <p>dashboard</p>
      </WebGate>,
    );
    await userEvent.type(await screen.findByLabelText('Login code'), 'nope');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('That code is wrong, used or expired.')).toBeInTheDocument();
    expect(screen.queryByText('dashboard')).toBeNull();
  });

  it('goes straight in when the browser already has a session, and comes back to the sign-in when it ends', async () => {
    const live = session({ check: () => Promise.resolve(true) });
    render(
      <WebGate session={live}>
        <p>dashboard</p>
      </WebGate>,
    );
    expect(await screen.findByText('dashboard')).toBeInTheDocument();
    live.expire();
    expect(await screen.findByText(/Your session ended/)).toBeInTheDocument();
    expect(screen.queryByText('dashboard')).toBeNull();
  });
});
