import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { BRAND } from '../brand';
import { makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';

import { App } from './App';

beforeEach(() => {
  localStorage.clear();
});

describe('App', () => {
  it('explains the empty list and lists backends with a status dot', async () => {
    renderWithApi(<App />, makeApi());
    expect(await screen.findByText(/No backends yet/)).toBeInTheDocument();
  });

  it('lists backends with a status dot', async () => {
    renderWithApi(
      <App />,
      makeApi({
        listBackends: () =>
          Promise.resolve([RUNNING, { ...STOPPED, path: '/work/b', name: 'blog', state: 'error' }]),
      }),
    );
    const workspace = await screen.findByRole('region', { name: 'Workspace' });
    expect(await within(workspace).findByText('Running')).toBeInTheDocument();
    expect(within(workspace).getByText('Could not start')).toBeInTheDocument();
  });

  it('opens distinct backend sections from the keyboard without nested tabs', async () => {
    renderWithApi(<App />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
    await userEvent.click(
      await within(screen.getByRole('navigation', { name: 'Backends' })).findByRole('button', {
        name: 'shop, Stopped',
      }),
    );
    expect(screen.queryByRole('tablist', { name: 'Backend sections' })).toBeNull();
    const rail = within(screen.getByRole('navigation', { name: 'Places' }));
    expect(rail.getByRole('button', { name: 'Mocks' })).toHaveAttribute('aria-current', 'page');
    rail.getByRole('button', { name: 'Mocks' }).focus();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(rail.getByRole('button', { name: 'Content' })).toHaveFocus();
    expect(rail.getByRole('button', { name: 'Content' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('This page needs shop running.')).toBeInTheDocument();
  });

  it('New backend is two steps: the folder, then the starting point', async () => {
    const created = { ...STOPPED, path: '/work/new', name: 'new' };
    const api = makeApi({
      pickNewFolder: () => Promise.resolve({ path: '/work/new', empty: true, hasBackend: false }),
      createBackend: () => Promise.resolve(created),
    });
    renderWithApi(<App />, api);
    await userEvent.click(
      screen.getAllByRole('button', {
        name: 'New backend',
      })[0] as HTMLButtonElement,
    );
    const dialog = screen.getByRole('dialog', { name: 'New backend' });
    expect(within(dialog).getByRole('button', { name: 'Create backend' })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Choose folder…' }));
    expect(await within(dialog).findByText('/work/new')).toBeInTheDocument();
    expect(
      within(dialog).getByRole('radio', {
        name: (name) => name.includes(`${BRAND.product.templateAppShortName} template`),
      }),
    ).toBeChecked();
    await userEvent.click(within(dialog).getByRole('radio', { name: /Empty/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create backend' }));
    await waitFor(() => {
      expect(api.createBackend).toHaveBeenCalledWith('/work/new', 'new', 'empty', null);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('refuses a folder that is not empty', async () => {
    const api = makeApi({
      pickNewFolder: () => Promise.resolve({ path: '/work/full', empty: false, hasBackend: false }),
    });
    renderWithApi(<App />, api);
    await userEvent.click(
      screen.getAllByRole('button', {
        name: 'New backend',
      })[0] as HTMLButtonElement,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Choose folder…' }));
    expect(await screen.findByText(/not empty/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create backend' })).toBeDisabled();
  });

  it('removing a backend asks first and says the folder stays', async () => {
    const api = makeApi({ listBackends: () => Promise.resolve([STOPPED]) });
    renderWithApi(<App />, api);
    await userEvent.click(
      within(await screen.findByRole('listitem', { name: 'shop' })).getByRole('button', {
        name: 'More actions for shop',
      }),
    );
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove from list' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('stay on disk');
    expect(api.removeBackend).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => {
      expect(api.removeBackend).toHaveBeenCalledWith('/work/shop');
    });
  });

  it('Open backend adds the chosen folder', async () => {
    const api = makeApi({ openBackend: () => Promise.resolve(STOPPED) });
    renderWithApi(<App />, api);
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Open folder' })[0] as HTMLButtonElement,
    );
    await waitFor(() => {
      expect(api.openBackend).toHaveBeenCalled();
    });
  });
});
