import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { HttpRequest } from '../api/types';
import { ToastProvider } from '../components';
import { GuideContext } from '../guide/context';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { ContentPlace } from './ContentPlace';

const collections = [
  { name: 'products', rows: 2, fields: [{ name: 'title', type: 'string' }] },
  { name: 'orders', rows: 0, fields: [{ name: 'total', type: 'number' }] },
];

beforeEach(() => {
  localStorage.clear();
});

describe('Content place (T17.D2, design D1)', () => {
  it('AC-D2-30: lists the tables with their counts beside the other parts and opens the first table', async () => {
    const api = makeApi({
      admin: adminRoutes({
        'GET /collections': () => collections,
        'GET /data/products': () => ({ rows: [{ id: 1, title: 'Lamp' }], total: 1, skip: 0, limit: 50 }),
        'GET /data/orders': () => ({ rows: [], total: 0, skip: 0, limit: 50 }),
        'GET /definition': () => ({ name: 'shop' }),
      }),
    });
    renderWithApi(<ToastProvider label="Notices" dismissLabel="Dismiss"><ContentPlace backend={RUNNING} /></ToastProvider>, api);
    const nav = screen.getByRole('navigation', { name: 'Content sections' });
    expect(await within(nav).findByRole('button', { name: 'products, 2 records' })).toHaveAttribute('aria-current', 'page');
    for (const name of ['orders, 0 records', 'Content', 'Users and tokens', 'Media']) expect(within(nav).getByRole('button', { name })).toBeInTheDocument();
    expect(await screen.findByRole('gridcell', { name: 'Lamp' })).toBeInTheDocument();
    within(nav).getByRole('button', { name: 'products, 2 records' }).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(within(nav).getByRole('button', { name: 'orders, 0 records' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { level: 2, name: 'orders' })).toBeInTheDocument();
    expect(screen.getByText('No records yet. Choose New record, or Import a JSON or CSV file.')).toBeInTheDocument();
  });

  it('AC-D2-31: Users and tokens and Media open their Night Yard screens', async () => {
    const api = makeApi({
      admin: adminRoutes({
        'GET /collections': () => collections,
        'GET /users': () => ({ users: [], total: 0, skip: 0, limit: 100 }),
        'GET /sessions': () => ({ sessions: [] }),
        'GET /media': () => ({ items: [], total: 0 }),
      }),
    });
    renderWithApi(<ToastProvider label="Notices" dismissLabel="Dismiss"><ContentPlace backend={RUNNING} /></ToastProvider>, api);
    await userEvent.click(await screen.findByRole('button', { name: 'Users and tokens' }));
    expect(screen.getByRole('button', { name: 'Users and tokens' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { level: 2, name: 'Users and tokens' })).toBeInTheDocument();
    expect(await screen.findByText('0 app users · 0 signed in now')).toBeInTheDocument();
    expect(screen.queryByRole('grid')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Media' }));
    expect(screen.getByRole('button', { name: 'Media' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('heading', { level: 2, name: 'Users and tokens' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Media' })).toBeInTheDocument();
  });

  it('AC-D2-32: with no tables, the empty state makes the first one and links to the guide', async () => {
    const seen: HttpRequest[] = [];
    const showGuide = vi.fn();
    const api = makeApi({ admin: adminRoutes({ 'GET /collections': () => [], 'POST /collections': (request) => (seen.push(request), { ok: true }) }) });
    renderWithApi(
      <GuideContext value={showGuide}>
        <ToastProvider label="Notices" dismissLabel="Dismiss"><ContentPlace backend={RUNNING} /></ToastProvider>
      </GuideContext>,
      api,
    );
    expect(await screen.findByRole('heading', { name: 'No tables yet' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Learn more' }));
    expect(showGuide).toHaveBeenCalledWith('data');
    await userEvent.click(screen.getAllByRole('button', { name: 'New table' })[0] ?? document.body);
    const dialog = screen.getByRole('dialog', { name: 'New table' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'tags');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create table' }));
    await waitFor(() => { expect(JSON.parse(seen[0]?.body ?? '{}')).toEqual({ name: 'tags', fields: [] }); });
  });

  it('AC-D2-33: a stopped backend shows the stopped line and reads nothing', () => {
    const api = makeApi();
    renderWithApi(<ContentPlace backend={STOPPED} />, api);
    expect(screen.getByText('Tables, users, media and content are read from shop while it runs. Start it to see and edit them.')).toBeInTheDocument();
    expect(api.admin).not.toHaveBeenCalled();
  });
});
