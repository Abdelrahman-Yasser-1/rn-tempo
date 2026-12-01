import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
import { makeApi, renderWithApi, STOPPED } from '../test/fakeApi';
import { Window } from './Window';
import { saveSignalState, signalReducer, initialSignalState } from './signalStore';
beforeEach(() => {
  localStorage.clear();
});
it.each(['stopped', 'error', 'starting'] as const)(
  'AC-1 shows the %s notice and configured port',
  async (state) => {
    saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path }));
    renderWithApi(
      <Window />,
      makeApi({
        listBackends: () =>
          Promise.resolve([
            { ...STOPPED, state, error: state === 'error' ? 'Port 8556 is in use' : null },
          ]),
      }),
    );
    const notice = await screen.findByRole(state === 'error' ? 'alert' : 'status', {
      name: 'Backend status',
    });
    expect(notice).toHaveTextContent(
      state === 'error'
        ? 'Port 8556 is in use'
        : state === 'starting'
          ? 'Starting shop'
          : 'shop is stopped. Start it to see and edit its endpoints, data and settings.',
    );
    expect(screen.getByText('This page needs shop running.')).toBeInTheDocument();
    if (state === 'stopped') {
      expect(screen.getAllByRole('button', { name: /^Start(?: shop)?$/ })).toHaveLength(2);
      expect(within(notice).getByRole('button', { name: 'Start shop' })).toBeInTheDocument();
    }
    if (state === 'error') {
      fireEvent.click(within(notice).getByRole('button', { name: 'Change port' }));
      expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute(
        'aria-current',
        'page',
      );
    }
  },
);
it('AC-2 toggles the sidebar with Control Command S and opens Connect', async () => {
  saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path }));
  renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
  fireEvent.click(await screen.findByRole('button', { name: 'Connect' }));
  expect(screen.getByRole('dialog', { name: 'Connect to shop' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Close Connect' }));
  fireEvent.keyDown(document, { key: 's', ctrlKey: true, metaKey: true });
  expect(document.querySelector('.signal-window')).toHaveAttribute('data-sidebar', 'false');
});

it.each(['viewer', 'admin'] as const)(
  'AC-3 preserves account and Settings permissions for %s',
  async (role) => {
    const unused = () => Promise.reject(new Error('Unexpected team operation'));
    const team: import('../api/team').TeamApi = {
      me: () =>
        Promise.resolve({
          publicOrigin: null,
          account: {
            id: 1,
            email: 'member@example.test',
            name: 'Member',
            owner: false,
            disabled: false,
            totp: false,
            recoveryCodesLeft: 0,
            invitePending: false,
            createdAt: '2026-01-01',
            lastLoginAt: null,
          },
          memberships: [{ backendId: STOPPED.path, role }],
        }),
      changePassword: unused,
      totpSetup: unused,
      totpEnable: unused,
      totpDisable: unused,
      newRecoveryCodes: unused,
      members: unused,
      invite: unused,
      setRole: unused,
      removeMember: unused,
      resetTotp: unused,
      resetLink: unused,
      accounts: unused,
      setDisabled: unused,
      apiKeys: unused,
      createApiKey: unused,
      revokeApiKey: unused,
      audit: unused,
    };
    saveSignalState(
      signalReducer(initialSignalState(), {
        type: 'open',
        backend: STOPPED.path,
        place: 'settings',
      }),
    );
    renderWithApi(<Window />, makeApi({ team, listBackends: () => Promise.resolve([STOPPED]) }));
    const account = await screen.findByRole('button', { name: 'member@example.test' });
    if (role === 'viewer') {
      expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
      expect(screen.queryByRole('region', { name: 'Team' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    } else {
      expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(screen.getByRole('region', { name: 'Team' })).toBeInTheDocument();
    }
    fireEvent.click(account);
    expect(screen.getByRole('dialog', { name: /your account/i })).toBeInTheDocument();
  },
);

it.each([{ metaKey: true }, { ctrlKey: true }])(
  'AC-5 opens the shortcuts with platform modifier %j and restores focus',
  async (modifier) => {
    renderWithApi(<Window />, makeApi());
    const opener = screen.getByRole('button', { name: /^Search/ });
    opener.focus();
    fireEvent.keyDown(document, { key: '/', ...modifier });
    const sheet = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(sheet).toHaveAttribute('aria-modal', 'true');
    const close = within(sheet).getByRole('button', { name: 'Close keyboard shortcuts' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  },
);

it('AC-5 exposes ordered landmarks and removes a closed sidebar from keyboard navigation', async () => {
  const user = userEvent.setup();
  renderWithApi(<Window />, makeApi());
  const navigation = screen.getByRole('navigation', { name: 'Backends' });
  const toolbar = screen.getByRole('banner');
  const main = screen.getByRole('main');
  expect(navigation.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(toolbar.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(main).getAllByRole('heading', { level: 1 })).toHaveLength(1);
  const home = within(navigation).getByRole('button', { name: 'Home' });
  expect(home).toHaveAttribute('aria-current', 'page');
  const toggle = within(toolbar).getByRole('button', { name: 'Show or hide the sidebar' });
  await user.click(toggle);
  expect(screen.queryByRole('navigation', { name: 'Backends' })).not.toBeInTheDocument();
  expect(navigation).toHaveAttribute('hidden');
  await user.tab({ shift: true });
  expect(home).not.toHaveFocus();
  await user.click(toggle);
  expect(navigation).not.toHaveAttribute('hidden');
});

it.each(['endpoints', 'data', 'traffic', 'settings'] as const)(
  'AC-5 gives the hosted %s page one primary heading',
  async (place) => {
    saveSignalState(signalReducer(initialSignalState(), { type: 'open', backend: STOPPED.path, place }));
    renderWithApi(<Window />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
    await screen.findByRole('button', { name: 'Connect' });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      { endpoints: 'Endpoints', data: 'Data', traffic: 'Traffic', settings: 'Settings' }[place],
    );
  },
);

it('AC-5 moves focus to the sidebar toggle when its shortcut hides a focused row', () => {
  renderWithApi(<Window />, makeApi());
  screen.getByRole('button', { name: 'Home' }).focus();
  fireEvent.keyDown(document, { key: 's', ctrlKey: true, metaKey: true });
  expect(screen.getByRole('button', { name: 'Show or hide the sidebar' })).toHaveFocus();
});
