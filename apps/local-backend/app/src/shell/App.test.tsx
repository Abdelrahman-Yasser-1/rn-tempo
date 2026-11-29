import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { BRAND } from '../brand';
import { makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';

import { App } from './App';

describe('App', () => {
  it('explains the empty list and lists backends with a status dot', async () => {
    renderWithApi(<App />, makeApi());
    expect(await screen.findByText(/No projects yet/)).toBeInTheDocument();
  });

  it('lists backends with a status dot', async () => {
    renderWithApi(
      <App />,
      makeApi({
        listBackends: () =>
          Promise.resolve([RUNNING, { ...STOPPED, path: '/work/b', name: 'blog', state: 'error' }]),
      }),
    );
    const sidebar = await screen.findByRole('region', { name: 'Projects' });
    expect(await within(sidebar).findByText('Running')).toBeInTheDocument();
    expect(within(sidebar).getByText('Error')).toBeInTheDocument();
  });

  it('opens distinct backend sections from the keyboard without nested tabs', async () => {
    renderWithApi(<App />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
    await userEvent.dblClick(
      await within(screen.getByRole('region', { name: 'Projects' })).findByRole('option', {
        name: 'shop',
      }),
    );
    expect(screen.queryByRole('tablist', { name: 'Backend sections' })).toBeNull();
    const navigation = within(screen.getByRole('navigation', { name: 'Project navigation' }));
    expect(navigation.getByRole('option', { name: 'Overview' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    navigation.getByRole('option', { name: 'Overview' }).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(navigation.getByRole('option', { name: 'Endpoints' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Endpoints' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Start the backend' })).toBeInTheDocument();
  });

  it('New backend is two steps: the folder, then the starting point', async () => {
    const created = { ...STOPPED, path: '/work/new', name: 'new' };
    const api = makeApi({
      pickNewFolder: () => Promise.resolve({ path: '/work/new', empty: true, hasBackend: false }),
      createBackend: () => Promise.resolve(created),
    });
    renderWithApi(<App />, api);
    await userEvent.click(
      within(await screen.findByRole('region', { name: 'Projects' })).getAllByRole('button', {
        name: 'New project',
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
      within(await screen.findByRole('region', { name: 'Projects' })).getAllByRole('button', {
        name: 'New project',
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
      await within(screen.getByRole('region', { name: 'Projects' })).findByRole('option', {
        name: 'shop',
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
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
    await userEvent.click(await screen.findByRole('button', { name: 'Open folder' }));
    await waitFor(() => {
      expect(api.openBackend).toHaveBeenCalled();
    });
  });
});
