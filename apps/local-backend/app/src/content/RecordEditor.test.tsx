import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import type { CollectionDef, HttpRequest } from '../api/types';
import { ToastProvider } from '../components';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, reply } from '../test/fakeApi';
import { TablesScreen } from './TablesScreen';

const products: CollectionDef = {
  name: 'products',
  rows: 2,
  fields: [
    { name: 'name', type: 'string', required: true },
    { name: 'price', type: 'number' },
    { name: 'in_stock', type: 'boolean' },
    { name: 'released', type: 'date' },
    { name: 'category', type: 'enum', enumValues: ['bags', 'apparel'] },
    { name: 'supplier', type: 'relation', relationTo: 'suppliers' },
    { name: 'image', type: 'media' },
    { name: 'specs', type: 'json' },
  ],
};
const rows = [
  { id: 1, name: 'Canvas tote', price: 320, in_stock: true, released: '2026-11-30T10:00:00Z', category: 'bags', supplier: 4, image: 'm1', specs: { fit: 'boxy' } },
  { id: 2, name: 'Tempo tee', price: 420, in_stock: false, released: null, category: 'apparel', supplier: null, image: null, specs: null },
];
type Routes = Record<string, (request: HttpRequest) => unknown>;

function setup(options: { role?: 'viewer' | 'owner'; routes?: Routes } = {}) {
  const seen: HttpRequest[] = [];
  const log = (answer: (request: HttpRequest) => unknown) => (request: HttpRequest) => (seen.push(request), answer(request));
  const api = makeApi({
    admin: adminRoutes({
      'GET /data/products': () => ({ rows, total: 2, skip: 0, limit: 50 }),
      'GET /definition': () => ({ name: 'shop' }),
      'GET /data/suppliers/:id': () => ({ id: 4, name: 'Nile Cotton' }),
      'GET /data/suppliers': () => ({ rows: [{ id: 4, name: 'Nile Cotton' }, { id: 7, name: 'Delta Mills' }], total: 2, skip: 0, limit: 50 }),
      'GET /media/:id': () => ({ id: 'm1', url: '/m1', originalName: 'tote-front.jpg', mime: 'image/jpeg', size: 217_088, createdAt: '2026-11-01' }),
      'PATCH /data/products/:id': log((request) => ({ ...rows[0], ...(JSON.parse(request.body ?? '{}') as object) })),
      'POST /data/products': log((request) => ({ id: 9, ...(JSON.parse(request.body ?? '{}') as object) })),
      'DELETE /data/products/:id': log(() => rows[0]),
      ...options.routes,
    }),
  });
  renderWithApi(
    <ToastProvider label="Notices" dismissLabel="Dismiss">
      <RoleProvider role={options.role ?? 'owner'}>
        <TablesScreen backend="/work/shop" table={products} tables={['products', 'suppliers']} />
      </RoleProvider>
    </ToastProvider>,
    api,
  );
  return { seen };
}
const body = (request: HttpRequest | undefined): unknown => JSON.parse(request?.body ?? '{}');

/** Opens record `id` with ↵ on its id cell, as the design says. */
async function open(id: string) {
  const cell = await screen.findByRole('gridcell', { name: id });
  cell.focus();
  await userEvent.keyboard('{Enter}');
  return screen.getByRole('complementary', { name: `Record ${id} of products` });
}

beforeEach(() => {
  localStorage.clear();
});

describe('Record editor (T17.D2, design D3)', () => {
  it('AC-D3-1: ↵ on the id opens the record beside the grid with a control for every field type', async () => {
    setup();
    const editor = await open('1');
    expect(screen.getByRole('grid', { name: 'Records of products' })).toBeInTheDocument();
    expect(within(editor).getByLabelText('name · text *')).toHaveValue('Canvas tote');
    // UX-23: the * is only drawn; the control itself says it is required.
    expect(within(editor).getByRole('textbox', { name: 'name · text' })).toHaveAttribute('aria-required', 'true');
    expect(within(editor).getByRole('textbox', { name: 'price · number' })).not.toHaveAttribute('aria-required');
    expect(within(editor).getByLabelText('price · number')).toHaveValue('320');
    expect(within(editor).getByRole('switch', { name: 'in_stock · boolean' })).toBeChecked();
    expect(within(editor).getByLabelText('released · date and time')).toHaveValue('2026-11-30T10:00:00Z');
    expect(within(editor).getByLabelText('category · enum')).toHaveValue('bags');
    expect(await within(editor).findByText('4 · Nile Cotton')).toBeInTheDocument();
    expect(await within(editor).findByText('tote-front.jpg')).toBeInTheDocument();
    expect(within(editor).getByText('212 KB')).toBeInTheDocument();
    expect(within(editor).getByLabelText('specs · JSON')).toHaveValue('{\n  "fit": "boxy"\n}');
    expect(screen.getByRole('gridcell', { name: 'Canvas tote' }).closest('tr')).toHaveAttribute('aria-current', 'true');
  });

  it('AC-D3-2: Save sends only the changed fields, names how many, and Undo puts them back', async () => {
    const { seen } = setup();
    const editor = await open('1');
    expect(within(editor).getByRole('status')).toHaveTextContent('No changes');
    await userEvent.clear(within(editor).getByLabelText('price · number'));
    await userEvent.type(within(editor).getByLabelText('price · number'), '350');
    await userEvent.click(within(editor).getByRole('switch', { name: 'in_stock · boolean' }));
    expect(within(editor).getByRole('status')).toHaveTextContent('2 fields changed');
    await userEvent.click(within(editor).getByRole('button', { name: 'Save' }));
    await waitFor(() => { expect(seen).toHaveLength(1); });
    expect([seen[0]?.method, seen[0]?.path, body(seen[0])]).toEqual(['PATCH', '/data/products/1', { price: 350, in_stock: false }]);
    expect(await screen.findByText('Saved 2 fields of record 1.')).toBeInTheDocument();
    expect(within(editor).getByRole('status')).toHaveTextContent('No changes');
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => { expect(seen).toHaveLength(2); });
    expect(body(seen[1])).toEqual({ price: 320, in_stock: true });
  });

  it('AC-D3-3: a value that cannot be read is named beside its field, Revert drops the edits, and a refusal is shown', async () => {
    const { seen } = setup({ routes: { 'PATCH /data/products/:id': () => reply({ detail: 'body.name: Must be unique.' }, 400) } });
    const editor = await open('1');
    const price = within(editor).getByLabelText('price · number');
    await userEvent.clear(price);
    await userEvent.type(price, 'lots');
    await userEvent.clear(within(editor).getByLabelText('released · date and time'));
    await userEvent.type(within(editor).getByLabelText('released · date and time'), 'soon');
    await userEvent.click(within(editor).getByRole('button', { name: 'Save' }));
    expect(await within(editor).findByText('Must be a number.')).toBeInTheDocument();
    expect(price).toHaveAttribute('aria-invalid', 'true');
    expect(price).toHaveAccessibleDescription('Must be a number.');
    expect(within(editor).getByText('Must be a date like 2026-11-17 or 2026-11-17T10:00:00Z.')).toBeInTheDocument();
    expect(seen).toHaveLength(0);
    await userEvent.click(within(editor).getByRole('button', { name: 'Revert' }));
    expect(price).toHaveValue('320');
    await userEvent.type(within(editor).getByLabelText('name · text *'), '!');
    await userEvent.click(within(editor).getByRole('button', { name: 'Save' }));
    expect(await within(editor).findByText('Must be unique.')).toBeInTheDocument();
    expect(within(editor).getByLabelText('name · text *')).toHaveAttribute('aria-invalid', 'true');
  });

  it('AC-D3-4: moving to another row moves the editor, and unsaved changes are asked about first', async () => {
    setup();
    const first = await open('1');
    await userEvent.keyboard('{ArrowDown}');
    const second = screen.getByRole('complementary', { name: 'Record 2 of products' });
    expect(first).not.toBeInTheDocument();
    await userEvent.type(within(second).getByLabelText('name · text *'), ' XL');
    await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}');
    const ask = screen.getByRole('alertdialog', { name: 'Discard changes to record 2?' });
    expect(ask).toHaveTextContent('Your changes to name are not saved.');
    await userEvent.click(within(ask).getByRole('button', { name: 'Keep editing' }));
    expect(within(second).getByLabelText('name · text *')).toHaveValue('Tempo tee XL');
    await userEvent.click(within(second).getByRole('button', { name: 'Previous record' }));
    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(screen.getByRole('complementary', { name: 'Record 1 of products' })).toBeInTheDocument();
  });

  it('AC-D3-5: New record opens the same editor empty, adds the record and can undo it', async () => {
    const { seen } = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'New record' }));
    const editor = screen.getByRole('complementary', { name: 'New record in products' });
    expect(within(editor).getByLabelText('name · text *')).toHaveFocus();
    await userEvent.click(within(editor).getByRole('button', { name: 'Add record' }));
    expect(within(editor).getByText('Required.')).toBeInTheDocument();
    await userEvent.type(within(editor).getByLabelText('name · text *'), 'Mug');
    await userEvent.selectOptions(within(editor).getByLabelText('category · enum'), 'apparel');
    await userEvent.click(within(editor).getByRole('button', { name: 'Choose supplier' }));
    await userEvent.click(await screen.findByRole('button', { name: '7 · Delta Mills' }));
    await userEvent.click(within(editor).getByRole('button', { name: 'Add record' }));
    await waitFor(() => { expect(seen).toHaveLength(1); });
    expect([seen[0]?.method, body(seen[0])]).toEqual(['POST', { name: 'Mug', in_stock: false, category: 'apparel', supplier: 7 }]);
    expect(await screen.findByRole('complementary', { name: 'Record 9 of products' })).toBeInTheDocument();
    expect(screen.getByText('Added record 9 to products.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => { expect(seen).toHaveLength(2); });
    expect([seen[1]?.method, seen[1]?.path]).toEqual(['DELETE', '/data/products/9']);
    await waitFor(() => { expect(screen.queryByRole('complementary')).toBeNull(); });
  });

  it('AC-D3-6: Delete asks first and closes the editor; ⌘S saves and Esc closes', async () => {
    const { seen } = setup();
    let editor = await open('1');
    await userEvent.click(within(editor).getByRole('button', { name: 'Delete…' }));
    const ask = screen.getByRole('alertdialog', { name: 'Delete 1 record?' });
    await userEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(seen).toHaveLength(0);
    await userEvent.click(within(editor).getByRole('button', { name: 'Delete…' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete 1 record' }));
    await waitFor(() => { expect(screen.queryByRole('complementary')).toBeNull(); });
    expect([seen[0]?.method, seen[0]?.path]).toEqual(['DELETE', '/data/products/1']);
    editor = await open('2');
    await userEvent.type(within(editor).getByLabelText('price · number'), '0');
    await userEvent.keyboard('{Meta>}s{/Meta}');
    await waitFor(() => { expect(seen).toHaveLength(2); });
    expect(body(seen[1])).toEqual({ price: 4200 });
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('AC-D3-7: a viewer reads the record but cannot change, save or delete it', async () => {
    setup({ role: 'viewer' });
    const editor = await open('1');
    expect(within(editor).getByText('You can read this record. Editors and owners can change it.')).toBeInTheDocument();
    expect(within(editor).getByLabelText('name · text *')).toHaveAttribute('readonly');
    expect(within(editor).getByRole('switch', { name: 'in_stock · boolean' })).toBeDisabled();
    expect(within(editor).getByLabelText('category · enum')).toBeDisabled();
    expect(within(editor).queryByRole('button', { name: 'Save' })).toBeNull();
    expect(within(editor).queryByRole('button', { name: 'Delete…' })).toBeNull();
    expect(within(editor).queryByRole('button', { name: 'Change supplier' })).toBeNull();
  });
});
