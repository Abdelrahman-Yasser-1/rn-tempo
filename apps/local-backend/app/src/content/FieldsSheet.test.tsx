import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import type { CollectionDef, Definition, HttpRequest } from '../api/types';
import { ToastProvider } from '../components';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, reply } from '../test/fakeApi';
import { TablesScreen } from './TablesScreen';

const orders: CollectionDef = {
  name: 'orders',
  rows: 312,
  fields: [
    { name: 'userId', type: 'relation', relationTo: 'users', required: true },
    { name: 'total', type: 'number', required: true, default: 0 },
    { name: 'status', type: 'enum', enumValues: ['new', 'paid'] },
  ],
};
const definition = (): Definition => ({
  name: 'shop',
  collections: [orders, { name: 'users', fields: [] }],
  endpoints: [
    { id: 'list', method: 'GET', path: '/v1/orders', type: 'crud', collection: 'orders', action: 'list', auth: 'bearer', ownerField: 'userId' },
    { id: 'open', method: 'GET', path: '/v1/orders/:id', type: 'crud', collection: 'orders', action: 'get' },
    { id: 'add', method: 'POST', path: '/v1/orders', type: 'crud', collection: 'orders', action: 'create', auth: 'bearer', ownerField: 'userId' },
  ],
});
const lost = (field: string, rows: number) => reply({ detail: 'This change deletes data.', confirmRequired: true, lost: [{ kind: 'field', collection: 'orders', field, rows }] }, 409);

function setup(options: { role?: 'viewer' | 'owner'; definition?: Definition; routes?: Record<string, (r: HttpRequest) => unknown> } = {}) {
  const seen: HttpRequest[] = [];
  const log = (answer: unknown) => (request: HttpRequest) => (seen.push(request), answer);
  const api = makeApi({
    admin: adminRoutes({
      'GET /data/orders': () => ({ rows: [{ id: 1, userId: 4, total: 20, status: 'new' }], total: 312, skip: 0, limit: 50 }),
      'GET /definition': () => options.definition ?? definition(),
      'PUT /definition': log({ ok: true }),
      'POST /collections/orders/fields': log({ ok: true }),
      'PUT /collections/orders/fields/:field': log({ ok: true }),
      'POST /collections/orders/fields/:field/rename': log({ ok: true }),
      'DELETE /collections/orders/fields/:field': log({ ok: true }),
      ...options.routes,
    }),
  });
  renderWithApi(
    <ToastProvider label="Notices" dismissLabel="Dismiss">
      <RoleProvider role={options.role ?? 'owner'}>
        <TablesScreen backend="/work/shop" table={orders} tables={['orders', 'users']} />
      </RoleProvider>
    </ToastProvider>,
    api,
  );
  return { api, seen };
}
const body = (request: HttpRequest | undefined): unknown => JSON.parse(request?.body ?? '{}');
const openFields = async () => {
  await userEvent.click(await screen.findByRole('tab', { name: 'Fields 3' }));
  return screen.getByRole('table', { name: 'Fields of orders' });
};
const row = (sheet: HTMLElement, name: string) => {
  const found = within(sheet).getAllByRole('row').find((item) => within(item).queryAllByRole('cell')[0]?.textContent.startsWith(name) === true);
  if (found === undefined) throw new Error(`no row ${name}`);
  return found;
};
const act = async (field: string, item: string) => {
  await userEvent.click(screen.getByRole('button', { name: `Actions for ${field}` }));
  await userEvent.click(screen.getByRole('menuitem', { name: item }));
};

beforeEach(() => {
  localStorage.clear();
});

describe('Fields sheet (T17.D2, design D4)', () => {
  it('AC-D2-114: the Fields tab lists every field with its type, Required, and who can read and write it', async () => {
    setup();
    const sheet = await openFields();
    expect(screen.getByRole('tab', { name: 'Fields 3', selected: true })).toHaveFocus();
    expect(await screen.findByText('312 records · 3 fields · owner field: userId')).toBeInTheDocument();
    expect(within(row(sheet, 'id')).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['id', 'id · generated', 'Always', 'Anyone', 'Nobody', '']);
    const owner = row(sheet, 'userId');
    expect(within(owner).getByText('owner')).toBeInTheDocument();
    expect(within(owner).getByText('Link → users')).toBeInTheDocument();
    expect(within(owner).getByText('Nobody · set to the caller')).toBeInTheDocument();
    expect(within(row(sheet, 'status')).getByText('One of a list · 2 values')).toBeInTheDocument();
    expect(within(row(sheet, 'total')).getByRole('switch', { name: 'total is required' })).toBeChecked();
    expect(within(row(sheet, 'status')).getByRole('switch', { name: 'status is required' })).not.toBeChecked();
    const read = screen.getByRole('combobox', { name: 'Who can read total' });
    expect(read).toHaveValue('anyone');
    expect(within(read).getAllByRole('option').map((option) => option.textContent)).toEqual(['Anyone', 'The owner', 'Nobody']);
    expect(within(row(sheet, 'total')).getAllByRole('cell')[4]).toHaveTextContent('The owner');
    expect(screen.getByRole('note')).toHaveTextContent('"The owner" compares userId with that token\'s user');
    await userEvent.click(screen.getByRole('tab', { name: 'Records' }));
    expect(await screen.findByRole('grid', { name: 'Records of orders' })).toBeInTheDocument();
  });

  it('AC-D2-115: Add field sends every detail of the type through the admin API, for each type the engine has', async () => {
    const { seen } = setup();
    await openFields();
    await userEvent.click(screen.getByRole('button', { name: 'Add field' }));
    const dialog = screen.getByRole('dialog', { name: 'Add a field' });
    expect(within(dialog).getAllByRole('option').map((option) => option.textContent)).toEqual(['Text', 'Number', 'Yes or no', 'Date', 'One of a list', 'JSON', 'Link to another table', 'Media file']);
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'buyer');
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Type' }), 'relation');
    expect(within(dialog).getAllByRole('option', { name: /users|orders/ }).map((option) => option.textContent)).toEqual(['users']);
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Links to' }), 'users');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Every value different' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add field' }));
    expect(await screen.findByText('Added buyer to orders.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Add a field' })).not.toBeInTheDocument();
    expect(seen[0]?.method).toBe('POST');
    expect(seen[0]?.path).toBe('/collections/orders/fields');
    expect(body(seen[0])).toEqual({ name: 'buyer', type: 'relation', unique: true, relationTo: 'users' });
  });

  it('AC-D2-116: a new type warns first, then the engine names the values lost and the change repeats with confirm', async () => {
    const { seen } = setup({ routes: { 'PUT /collections/orders/fields/:field': (request) => (seen.push(request), request.path.includes('confirm=true') ? { ok: true } : lost('total', 300)) } });
    await openFields();
    await act('total', 'Change type and rules…');
    const dialog = screen.getByRole('dialog', { name: 'Change total' });
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toBeDisabled();
    await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Type' }), 'string');
    expect(within(dialog).getByText(/A new type empties total in every record/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save change' }));
    const loss = await screen.findByRole('dialog', { name: 'This deletes data' });
    expect(within(loss).getByText('The field "orders.total" and its 300 saved values')).toBeInTheDocument();
    await userEvent.click(within(loss).getByRole('button', { name: 'Delete it' }));
    expect(await screen.findByText('Saved total.')).toBeInTheDocument();
    expect(seen.map((request) => request.path)).toEqual(['/collections/orders/fields/total', '/collections/orders/fields/total?confirm=true']);
    expect(body(seen[1])).toEqual({ default: 0, name: 'total', type: 'string', required: true });
  });

  it('AC-D2-117: Remove asks first, then lists what the engine would delete; Cancel there keeps the field', async () => {
    const { seen } = setup({ routes: { 'DELETE /collections/orders/fields/:field': (request) => (seen.push(request), request.path.includes('confirm=true') ? { ok: true } : lost('status', 12)) } });
    await openFields();
    await act('status', 'Remove…');
    const ask = screen.getByRole('dialog', { name: 'Remove status?' });
    expect(within(ask).getByText(/you see how many before anything is deleted/)).toBeInTheDocument();
    await userEvent.click(within(ask).getByRole('button', { name: 'Remove field' }));
    const loss = await screen.findByRole('dialog', { name: 'This deletes data' });
    expect(within(loss).getByText('The field "orders.status" and its 12 saved values')).toBeInTheDocument();
    await userEvent.click(within(loss).getByRole('button', { name: 'Cancel' }));
    expect(seen).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Remove field' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'This deletes data' })).getByRole('button', { name: 'Delete it' }));
    expect(await screen.findByText('Removed status from orders.')).toBeInTheDocument();
    expect(seen.map((request) => `${request.method} ${request.path}`)).toEqual(['DELETE /collections/orders/fields/status', 'DELETE /collections/orders/fields/status', 'DELETE /collections/orders/fields/status?confirm=true']);
  });

  it('AC-D2-118: Read saves the hidden fields of the wider endpoints through the definition, and Undo puts them back', async () => {
    const { seen } = setup();
    await openFields();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Who can read total' }), 'owner');
    expect(await screen.findByText('The owner can read total now.')).toBeInTheDocument();
    const saved = body(seen[0]) as Definition;
    expect(seen[0]?.path).toBe('/definition');
    expect(saved.endpoints?.map((endpoint) => (endpoint.type === 'crud' ? endpoint.hiddenFields : null))).toEqual([[], ['total'], []]);
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => { expect(seen).toHaveLength(2); });
    const undone = body(seen[1]) as Definition;
    expect(undone.endpoints?.map((endpoint) => (endpoint.type === 'crud' ? endpoint.hiddenFields : null))).toEqual([[], [], []]);
  });

  it('AC-D2-119: Required switches in place, Rename sends the new name, and Move down saves the new order', async () => {
    const { seen } = setup();
    await openFields();
    await userEvent.click(screen.getByRole('switch', { name: 'status is required' }));
    expect(await screen.findByText('status is required now.')).toBeInTheDocument();
    expect(body(seen[0])).toEqual({ name: 'status', type: 'enum', required: true, enumValues: ['new', 'paid'] });
    await act('status', 'Rename…');
    const dialog = screen.getByRole('dialog', { name: 'Rename status' });
    const name = within(dialog).getByRole('textbox', { name: 'New name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'state{Enter}');
    expect(await screen.findByText('Renamed status to state.')).toBeInTheDocument();
    expect(seen[1]?.path).toBe('/collections/orders/fields/status/rename');
    expect(body(seen[1])).toEqual({ to: 'state' });
    await act('userId', 'Move down');
    expect(await screen.findByText('Moved userId down.')).toBeInTheDocument();
    expect((body(seen[2]) as Definition).collections?.[0]?.fields.map((field) => field.name)).toEqual(['total', 'userId', 'status']);
  });

  it('AC-D2-120: a viewer reads the sheet without controls, and a table no endpoint serves says nobody can reach it', async () => {
    setup({ role: 'viewer', definition: { name: 'shop', collections: [orders], endpoints: [] } });
    const sheet = await openFields();
    expect(screen.queryByRole('button', { name: 'Add field' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Actions for/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'total is required' })).toBeDisabled();
    expect(await screen.findByText('No endpoint serves orders, so no app can read or write its fields yet. Add one in Mocks.')).toBeInTheDocument();
    expect(within(row(sheet, 'total')).getAllByRole('cell').slice(3).map((cell) => cell.textContent)).toEqual(['Nobody', 'Nobody']);
  });

  it('AC-D2-121: switching to Fields with an unsaved record asks first, and Keep editing stays on the record', async () => {
    setup();
    (await screen.findByRole('gridcell', { name: '1' })).focus();
    await userEvent.keyboard('{Enter}');
    const total = within(screen.getByRole('complementary', { name: 'Record 1 of orders' })).getByLabelText('total · number · required');
    await userEvent.clear(total);
    await userEvent.type(total, '25');
    await userEvent.click(screen.getByRole('tab', { name: 'Fields 3' }));
    const ask = screen.getByRole('alertdialog', { name: 'Discard changes to record 1?' });
    await userEvent.click(within(ask).getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByRole('grid', { name: 'Records of orders' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Fields 3' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Discard changes' }));
    expect(screen.getByRole('table', { name: 'Fields of orders' })).toBeInTheDocument();
  });
});
