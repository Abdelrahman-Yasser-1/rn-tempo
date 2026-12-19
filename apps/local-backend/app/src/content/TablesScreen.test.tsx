import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Api } from '../api/client';
import type { CollectionDef, HttpRequest } from '../api/types';
import { ToastProvider } from '../components';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, reply } from '../test/fakeApi';
import { TablesScreen } from './TablesScreen';

const products: CollectionDef = {
  name: 'products',
  rows: 3,
  fields: [
    { name: 'title', type: 'string', required: true },
    { name: 'price', type: 'number' },
    { name: 'active', type: 'boolean' },
  ],
};
const rows = [
  { id: 1, title: 'Lamp', price: 9.5, active: true },
  { id: 2, title: 'Desk', price: 80, active: false },
  { id: 3, title: 'Mug', price: 4, active: true },
];

function setup(options: { role?: 'viewer' | 'owner'; api?: Partial<Api>; routes?: Record<string, (r: HttpRequest) => unknown> } = {}) {
  const seen: HttpRequest[] = [];
  const log = (answer: unknown) => (request: HttpRequest) => (seen.push(request), answer);
  const api = makeApi({
    admin: adminRoutes({
      'GET /data/products': () => ({ rows, total: 148, skip: 0, limit: 50 }),
      'GET /definition': () => ({ name: 'shop', endpoints: [{ id: 'a', method: 'GET', path: '/v1/products', type: 'crud', collection: 'products', action: 'list' }] }),
      'PATCH /data/products/:id': log({ id: 1 }),
      'DELETE /data/products/:id': log({ id: 1 }),
      'POST /data/products': log({ id: 9 }),
      ...options.routes,
    }),
    ...options.api,
  });
  renderWithApi(
    <ToastProvider label="Notices" dismissLabel="Dismiss">
      <RoleProvider role={options.role ?? 'owner'}>
        <TablesScreen backend="/work/shop" table={products} tables={['products']} />
      </RoleProvider>
    </ToastProvider>,
    api,
  );
  return { api, seen };
}
const body = (request: HttpRequest | undefined): unknown => JSON.parse(request?.body ?? '{}');

beforeEach(() => {
  localStorage.clear();
});

describe('Generate rows (M21)', () => {
  const answer = { created: 25, seed: 'abc123', ids: [1, 2] };

  const setupGenerate = () => {
    const calls: HttpRequest[] = [];
    setup({ routes: { 'POST /content/tables/products/generate': (request) => (calls.push(request), answer) } });
    return { seen: calls };
  };

  it('AC-M21: Generate rows sends the count and the seed, then says what it made and the seed', async () => {
    const { seen } = setupGenerate();
    await screen.findByRole('gridcell', { name: 'Lamp' });
    await userEvent.click(screen.getByRole('button', { name: 'More actions for products' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Generate rows…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Generate rows for products' });
    const count = within(dialog).getByLabelText('How many rows (1 to 1000)');
    await userEvent.clear(count);
    await userEvent.type(count, '25');
    await userEvent.type(within(dialog).getByLabelText('Seed (optional)'), 'abc123');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Generate' }));
    await waitFor(() => { expect(seen.some((request) => request.path.endsWith('/generate'))).toBe(true); });
    expect(body(seen.find((request) => request.path.endsWith('/generate')))).toEqual({ count: 25, seed: 'abc123' });
    expect(await screen.findByText('Generated 25 rows. Seed abc123 makes them again.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Generate rows for products' })).toBeNull();
  });

  it('AC-M21: the count must be 1 to 1000, and a seed left empty is not sent', async () => {
    const { seen } = setupGenerate();
    await screen.findByRole('gridcell', { name: 'Lamp' });
    await userEvent.click(screen.getByRole('button', { name: 'More actions for products' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Generate rows…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Generate rows for products' });
    const count = within(dialog).getByLabelText('How many rows (1 to 1000)');
    for (const bad of ['0', '1001', '2.5', '']) {
      await userEvent.clear(count);
      if (bad !== '') await userEvent.type(count, bad);
      expect(within(dialog).getByRole('button', { name: 'Generate' })).toBeDisabled();
    }
    await userEvent.clear(count);
    await userEvent.type(count, '1000');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Generate' }));
    await waitFor(() => { expect(seen.some((request) => request.path.endsWith('/generate'))).toBe(true); });
    expect(body(seen.find((request) => request.path.endsWith('/generate')))).toEqual({ count: 1000 });
  });

  it('AC-M21: a viewer is not offered Generate rows', async () => {
    setup({ role: 'viewer' });
    await screen.findByRole('gridcell', { name: 'Lamp' });
    const more = screen.queryByRole('button', { name: 'More actions for products' });
    if (more !== null) await userEvent.click(more);
    expect(screen.queryByRole('menuitem', { name: 'Generate rows…' })).toBeNull();
  });
});

describe('Tables (T17.D2, design D2)', () => {
  it('AC-D2-10: shows the records in a grid under a header with the count, address and fields', async () => {
    setup();
    expect(await screen.findByRole('gridcell', { name: 'Lamp' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'products' })).toBeInTheDocument();
    expect(await screen.findByText('148 records · served at /v1/products · 3 fields')).toBeInTheDocument();
    const grid = screen.getByRole('grid', { name: 'Records of products' });
    expect(within(grid).getByRole('columnheader', { name: 'price' })).toBeInTheDocument();
    expect(within(grid).getAllByRole('gridcell', { name: 'false' })).toHaveLength(1);
  });

  it('AC-D2-11: double-click edits a cell and ↵ saves the new value', async () => {
    const { seen } = setup();
    await userEvent.dblClick(await screen.findByRole('gridcell', { name: '9.5' }));
    const editor = screen.getByRole('textbox', { name: 'price of record 1' });
    expect(editor).toHaveFocus();
    await userEvent.clear(editor);
    await userEvent.type(editor, '12{Enter}');
    await waitFor(() => { expect(seen).toHaveLength(1); });
    expect(seen[0]?.method).toBe('PATCH');
    expect(seen[0]?.path).toBe('/data/products/1');
    expect(body(seen[0])).toEqual({ price: 12 });
    expect(screen.queryByRole('textbox', { name: 'price of record 1' })).toBeNull();
    expect(screen.getByRole('gridcell', { name: '9.5' })).toHaveFocus();
  });

  it('AC-D2-12: ↵ on a focused cell edits it, Tab saves and moves on, Esc cancels', async () => {
    const { seen } = setup();
    const cell = await screen.findByRole('gridcell', { name: 'Lamp' });
    cell.focus();
    await userEvent.keyboard('{Enter}');
    const title = screen.getByRole('textbox', { name: 'title of record 1' });
    await userEvent.clear(title);
    await userEvent.type(title, 'Lantern');
    await userEvent.keyboard('{Tab}');
    expect(screen.getByRole('textbox', { name: 'price of record 1' })).toHaveFocus();
    await waitFor(() => { expect(seen).toHaveLength(1); });
    expect(body(seen[0])).toEqual({ title: 'Lantern' });
    await userEvent.type(screen.getByRole('textbox', { name: 'price of record 1' }), '5');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(seen).toHaveLength(1);
    expect(screen.getByRole('gridcell', { name: '9.5' })).toHaveFocus();
  });

  it('AC-D2-13: arrow keys move the focused cell and a value that cannot be read is named, not sent', async () => {
    const { seen } = setup();
    const cell = await screen.findByRole('gridcell', { name: 'Lamp' });
    cell.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('gridcell', { name: 'Desk' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}{Enter}');
    const editor = screen.getByRole('textbox', { name: 'price of record 2' });
    await userEvent.clear(editor);
    await userEvent.type(editor, 'lots{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('price of record 2: Must be a number.');
    expect(seen).toHaveLength(0);
  });

  it('AC-D2-14: selects several records and deletes them after a confirm', async () => {
    const { seen } = setup();
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Select record 1' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select record 3' }), { shiftKey: true });
    const bar = screen.getByRole('group', { name: 'Selected records' });
    expect(bar).toHaveTextContent('3 selected');
    expect(bar).toHaveTextContent('of 148');
    await userEvent.click(within(bar).getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete 3 records?' });
    expect(dialog).toHaveTextContent('Records 1, 2, 3 of products are deleted for good.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(seen).toHaveLength(0);
    await userEvent.click(within(bar).getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete 3 records' }));
    await waitFor(() => { expect(seen.map((request) => request.path)).toEqual(['/data/products/1', '/data/products/2', '/data/products/3']); });
    expect(await screen.findByText('Deleted 3 records.')).toBeInTheDocument();
  });

  it('AC-D2-15: ⌘-click and Space select records, Esc clears, and ⌘⌫ asks to delete them', async () => {
    setup();
    fireEvent.click(await screen.findByRole('gridcell', { name: 'Desk' }), { metaKey: true });
    expect(screen.getByRole('group', { name: 'Selected records' })).toHaveTextContent('1 selected');
    const mug = screen.getByRole('gridcell', { name: 'Mug' });
    mug.focus();
    await userEvent.keyboard(' ');
    expect(screen.getByRole('group', { name: 'Selected records' })).toHaveTextContent('2 selected');
    await userEvent.keyboard('{Meta>}{Backspace}{/Meta}');
    expect(screen.getByRole('alertdialog', { name: 'Delete 2 records?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    mug.focus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Selected records' })).toBeNull();
  });

  it('AC-D2-16: Duplicate and Set field act on every selected record', async () => {
    const { seen } = setup();
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Select record 1' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select record 2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    await waitFor(() => { expect(seen).toHaveLength(2); });
    expect(seen.map(body)).toEqual([{ title: 'Lamp', price: 9.5, active: true }, { title: 'Desk', price: 80, active: false }]);
    await userEvent.click(screen.getByRole('button', { name: 'Set field…' }));
    const dialog = screen.getByRole('dialog', { name: 'Set a field on 2 records' });
    await userEvent.selectOptions(within(dialog).getByLabelText('Field'), 'active');
    await userEvent.selectOptions(within(dialog).getByLabelText('Value'), 'false');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Set active on 2 records' }));
    await waitFor(() => { expect(seen).toHaveLength(4); });
    expect(seen.slice(2).map((request) => [request.method, request.path, body(request)])).toEqual([
      ['PATCH', '/data/products/1', { active: false }],
      ['PATCH', '/data/products/2', { active: false }],
    ]);
  });

  it('AC-D2-17: exports the whole table or the selected records', async () => {
    const saveExport = vi.fn<Api['saveExport']>(() => Promise.resolve('/tmp/products.csv'));
    setup({ api: { saveExport }, routes: { 'GET /data/products': () => ({ rows, total: 3, skip: 0, limit: 50 }) } });
    await screen.findByRole('gridcell', { name: 'Lamp' });
    await userEvent.click(screen.getByRole('button', { name: 'Export' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Export as CSV' }));
    await waitFor(() => { expect(saveExport).toHaveBeenCalledWith('products', 'csv', expect.stringContaining('id,title,price,active\n1,Lamp,9.5,true')); });
    expect(await screen.findByText('Saved 3 records to /tmp/products.csv.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select record 2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Export 1' }));
    await waitFor(() => { expect(saveExport).toHaveBeenLastCalledWith('products', 'json', expect.stringContaining('"Desk"')); });
    expect(saveExport.mock.lastCall?.[2]).not.toContain('Lamp');
  });

  it('AC-D2-18: import previews the rows and the columns it leaves out before adding them', async () => {
    const pickImportFile = vi.fn(() => Promise.resolve({ name: 'more.csv', text: 'title,price,colour\nChair,25,red\nStool,12,blue\n' }));
    const { seen } = setup({ api: { pickImportFile } });
    await userEvent.click(await screen.findByRole('button', { name: 'Import' }));
    const dialog = await screen.findByRole('dialog', { name: 'Import into products' });
    expect(dialog).toHaveTextContent('2 records from more.csv.');
    expect(within(dialog).getByRole('cell', { name: 'Chair' })).toBeInTheDocument();
    expect(dialog).toHaveTextContent('products has no field for these columns, so they are left out: colour.');
    expect(seen).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Import 2 records' }));
    await waitFor(() => { expect(seen).toHaveLength(2); });
    expect(seen.map(body)).toEqual([{ title: 'Chair', price: 25 }, { title: 'Stool', price: 12 }]);
    expect(await screen.findByText('Imported 2 records.')).toBeInTheDocument();
  });

  it('AC-M23: UX-12 the record sheet has a visible Back that closes it', async () => {
    setup();
    const id = await screen.findByRole('gridcell', { name: '2' });
    id.focus();
    await userEvent.keyboard('{Enter}');
    const sheet = screen.getByRole('complementary', { name: 'Record 2 of products' });
    const back = within(sheet).getByRole('button', { name: 'Back to products' });
    expect(back).toHaveTextContent('Back');
    await userEvent.click(back);
    expect(screen.queryByRole('complementary', { name: 'Record 2 of products' })).toBeNull();
  });

  it('AC-D2-19: ↵ on the id opens the record, and a header sorts the grid', async () => {
    const { api } = setup();
    const id = await screen.findByRole('gridcell', { name: '2' });
    id.focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('complementary', { name: 'Record 2 of products' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close record 2' }));
    await userEvent.click(screen.getByRole('button', { name: 'price' }));
    await waitFor(() => { expect(vi.mocked(api.admin).mock.calls.some(([, request]) => request.path.endsWith('&sort=price'))).toBe(true); });
    expect(screen.getByRole('columnheader', { name: /price/ })).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByText('sorted by price ↑')).toBeInTheDocument();
  });

  it('AC-D2-20: an edit the engine refuses is named', async () => {
    setup({ routes: { 'PATCH /data/products/:id': () => reply({ detail: 'title must be unique.' }, 400) } });
    await userEvent.dblClick(await screen.findByRole('gridcell', { name: 'Desk' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'title of record 2' }), 'x{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('title of record 2 was not saved: title must be unique.');
  });

  it('AC-D2-21: a viewer reads and exports but cannot edit, import or delete', async () => {
    setup({ role: 'viewer' });
    await userEvent.dblClick(await screen.findByRole('gridcell', { name: 'Lamp' }));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Import' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'New record' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select record 1' }));
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });
});
