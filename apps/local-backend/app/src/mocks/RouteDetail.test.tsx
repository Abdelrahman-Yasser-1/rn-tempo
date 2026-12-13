import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { Role } from '../api/team';
import type { Definition, EndpointDef, HttpRequest } from '../api/types';
import { ToastProvider } from '../components/Toast';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, RUNNING } from '../test/fakeApi';
import { MocksScreen } from './MocksScreen';

const example = { productId: 'prd_0192', quantity: 2 };
const cartItem: EndpointDef = {
  id: 'post.cart.items',
  type: 'static',
  method: 'POST',
  path: '/carts/:cartId/items',
  status: 201,
  scenarios: { outOfStock: { status: 409, description: 'No stock left' } },
  request: {
    query: { type: 'object', properties: { currency: { type: 'string', example: 'EGP' } } },
    body: { type: 'object', properties: { productId: { type: 'string' }, quantity: { type: 'integer', minimum: 1 } }, required: ['productId'] },
    headers: [{ name: 'Idempotency-Key', required: true, example: 'c0ffee-01' }],
    example,
    invalidRequests: 'reject',
  },
};

const definition: Definition = {
  name: 'shop',
  collections: [{ name: 'cart_items', fields: [{ name: 'productId', type: 'string', required: true }, { name: 'note', type: 'string' }] }],
  imports: [{ source: 'specs/openapi.yaml', format: 'openapi-3.1', importedAt: '2026-12-01T10:00:00Z', hash: 'x' }],
  endpoints: [
    cartItem,
    { id: 'post.items', type: 'crud', method: 'POST', path: '/items', collection: 'cart_items', action: 'create', auth: 'bearer' },
    { id: 'live', type: 'sse', method: 'GET', path: '/live' },
  ],
};

function setup({ role = 'owner', data = definition }: { role?: Role; data?: Definition } = {}) {
  const puts: HttpRequest[] = [];
  let current = data;
  const onOpenTable = vi.fn();
  const api = makeApi({
    admin: adminRoutes({
      'GET /definition': () => current,
      'GET /scenarios': () => ({ active: {}, endpoints: [{ id: 'post.cart.items', scenarios: ['outOfStock'] }] }),
      'GET /stats': () => ({ requestsPerMinute: 0, total: 0, errors: 0, errorRate: 0, collections: {}, endpoints: [] }),
      'GET /users': () => ({ users: [], total: 0, skip: 0, limit: 100 }),
      'PUT /endpoints/:id': (request, params) => {
        puts.push(request);
        const next = JSON.parse(request.body ?? '{}') as EndpointDef;
        current = { ...current, endpoints: (current.endpoints ?? []).map((endpoint) => (endpoint.id === params.id ? next : endpoint)) };
        return { ok: true };
      },
    }),
  });
  renderWithApi(
    <ToastProvider label="Notices" dismissLabel="Dismiss">
      <RoleProvider role={role}>
        <MocksScreen backend={RUNNING} onOpenTable={onOpenTable} />
      </RoleProvider>
    </ToastProvider>,
    api,
  );
  return { puts, onOpenTable };
}

const views = () => within(screen.getByRole('tablist', { name: 'Route views' }).parentElement ?? document.body).getAllByRole('tab').map((tab) => tab.textContent);
const choose = async (name: RegExp) => {
  await userEvent.click(await screen.findByRole('option', { name }));
};

describe('Mocks route detail', () => {
  it('AC-D1-8: shows Request, Responses, Try it and Checks as segmented views where each applies', async () => {
    setup();
    await screen.findByRole('heading', { level: 2, name: 'POST /carts/:cartId/items' });
    expect(views()).toEqual(['Request', 'Responses', 'Try it', 'Checks']);
    expect(screen.getByRole('tab', { name: 'Request' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('button', { name: /^Close/ })).toBeNull();
    await choose(/^POST \/items/);
    expect(views()).toEqual(['Request', 'Responses', 'Try it']);
    await choose(/^GET \/live/);
    expect(views()).toEqual(['Live', 'Request', 'Responses']);
  });

  it('AC-D1-9: the Request tab lists path params, query, headers with Required, the body fields and the example body', async () => {
    setup();
    const params = await screen.findByRole('table', { name: 'Path params' });
    expect(within(params).getByText('cartId')).toBeInTheDocument();
    expect(within(params).getByRole('switch', { name: 'cartId required' })).toBeDisabled();
    expect(within(screen.getByRole('table', { name: 'Query' })).getByText('EGP')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Header 1 name' })).toHaveValue('Idempotency-Key');
    expect(screen.getByRole('switch', { name: 'Idempotency-Key required' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText('inherited')).toBeNull();
    const body = screen.getByRole('table', { name: 'Body fields' });
    expect(within(body).getByRole('switch', { name: 'productId required' })).toHaveAttribute('aria-checked', 'true');
    expect(within(body).getByText('integer ≥ 1')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Example body' })).toHaveValue(JSON.stringify(example, null, 2));
    expect(screen.getByText('valid JSON')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Unsaved request changes' })).toBeNull();
  });

  it('AC-D1-10: saves edited headers and the example body to backend.json through the endpoint route', async () => {
    const { puts } = setup();
    await userEvent.click(await screen.findByRole('switch', { name: 'Idempotency-Key required' }));
    await userEvent.click(screen.getByRole('button', { name: '+ Add header' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Header 2 name' }), 'x-tenant');
    await userEvent.type(screen.getByRole('textbox', { name: 'Header 2 example' }), 'acme');
    fireEvent.change(screen.getByRole('textbox', { name: 'Example body' }), { target: { value: '{"productId":"prd_7"}' } });
    await userEvent.click(within(screen.getByRole('group', { name: 'Unsaved request changes' })).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved the request of POST /carts/:cartId/items.')).toBeInTheDocument();
    expect(puts).toHaveLength(1);
    expect(puts[0]?.path).toBe('/endpoints/post.cart.items');
    const saved = JSON.parse(puts[0]?.body ?? '{}') as EndpointDef;
    expect(saved).toMatchObject({ id: 'post.cart.items', status: 201, scenarios: { outOfStock: { status: 409 } } });
    expect(saved.type === 'static' ? saved.request : null).toMatchObject({
      invalidRequests: 'reject',
      headers: [{ name: 'Idempotency-Key', required: false, example: 'c0ffee-01' }, { name: 'x-tenant', required: false, example: 'acme' }],
      example: { productId: 'prd_7' },
    });
    await waitFor(() => {
      expect(screen.queryByRole('group', { name: 'Unsaved request changes' })).toBeNull();
    });
    expect(screen.getByRole('textbox', { name: 'Header 2 name' })).toHaveValue('x-tenant');
  });

  it('AC-D1-11: Needs sign-in adds a locked, required Authorization header and saves auth bearer; Discard drops edits', async () => {
    const { puts } = setup();
    await userEvent.click(await screen.findByRole('switch', { name: 'Needs sign-in' }));
    const headers = screen.getByRole('table', { name: 'Headers' });
    expect(within(headers).getByText('inherited')).toBeInTheDocument();
    expect(within(headers).getByRole('switch', { name: 'Authorization required, set by Needs sign-in' })).toBeDisabled();
    await userEvent.clear(screen.getByRole('textbox', { name: 'Header 1 name' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Header 1 name' }), 'authorization');
    expect(screen.getByRole('alert')).toHaveTextContent('Needs sign-in already adds the Authorization header.');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Remove authorization' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    const saved = JSON.parse(puts[0]?.body ?? '{}') as EndpointDef;
    expect(saved.auth).toBe('bearer');
    expect(saved.type === 'static' ? saved.request?.headers : null).toBeUndefined();
    await screen.findByText('Saved the request of POST /carts/:cartId/items.');
    await userEvent.click(screen.getByRole('switch', { name: 'Needs sign-in' }));
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.getByRole('switch', { name: 'Needs sign-in' })).toHaveAttribute('aria-checked', 'true');
  });

  it('AC-D1-12: an example body that is not JSON cannot be saved', async () => {
    setup();
    fireEvent.change(await screen.findByRole('textbox', { name: 'Example body' }), { target: { value: '{"productId":' } });
    expect(screen.getByText('not valid JSON')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('The example body is not valid JSON.');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('AC-D1-13: a crud route takes its body fields from the collection, with a link to its table in Content', async () => {
    const { onOpenTable } = setup();
    await choose(/^POST \/items/);
    expect(screen.getByText('inherited')).toBeInTheDocument();
    const body = screen.getByRole('table', { name: 'Body fields' });
    expect(within(body).getByRole('switch', { name: 'productId required' })).toHaveAttribute('aria-checked', 'true');
    expect(within(body).getByRole('switch', { name: 'note required' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByRole('textbox', { name: 'Example body' })).toBeNull();
    expect(screen.queryByRole('button', { name: '+ Add header' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Open the cart_items table in Content' }));
    expect(onOpenTable).toHaveBeenCalledWith('cart_items');
  });

  it('AC-D1-14: a viewer reads the Request tab without editing it', async () => {
    setup({ role: 'viewer' });
    await screen.findByRole('table', { name: 'Headers' });
    expect(screen.queryByRole('textbox', { name: 'Header 1 name' })).toBeNull();
    expect(screen.getByText('Idempotency-Key')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Needs sign-in' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: '+ Add header' })).toBeNull();
  });

  it('AC-D1-15: Responses lists the scenarios and Checks shows the request validation from the linked file', async () => {
    setup();
    await userEvent.click(await screen.findByRole('tab', { name: 'Responses' }));
    expect(within(screen.getByRole('listbox', { name: 'Scenarios' })).getByRole('option', { name: 'outOfStock, 409' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Checks' }));
    expect(screen.getByText(/^Checks the /)).toHaveTextContent('Checks the query, body and 1 required header of every request against openapi.yaml.');
    expect(screen.getByRole('switch', { name: 'Strict: respond 400 when a request breaks the spec' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText(/Only wrong params, query and body fields get 400/)).toHaveTextContent('Set on this route.');
  });
});
