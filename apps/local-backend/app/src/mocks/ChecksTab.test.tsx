import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { Role } from '../api/team';
import type { Definition, EndpointDef, HttpRequest, RequestEntry } from '../api/types';
import { ToastProvider } from '../components/Toast';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, RUNNING } from '../test/fakeApi';
import { MocksScreen } from './MocksScreen';

const checkout: EndpointDef = {
  id: 'post.checkout',
  type: 'static',
  method: 'POST',
  path: '/checkout',
  status: 201,
  request: {
    body: { type: 'object', properties: { cartId: { type: 'string' } }, required: ['cartId'] },
    headers: [{ name: 'Idempotency-Key', required: true }],
  },
};

const linked: Definition = {
  name: 'shop',
  basePath: '/v1',
  imports: [{ source: 'specs/openapi.yaml', format: 'openapi-3.1', importedAt: '2026-12-01T10:00:00Z', hash: 'x' }],
  endpoints: [checkout],
};

const log: RequestEntry[] = [
  { id: 1, at: '2026-12-13T10:00:00Z', method: 'POST', url: '/v1/checkout', status: 201, ms: 4, missingHeaders: ['Idempotency-Key'], req: { body: { cartId: 'crt_1' } }, res: {} },
  { id: 2, at: '2026-12-13T10:01:00Z', method: 'GET', url: '/v1/checkout', status: 404, ms: 1, req: {}, res: {} },
  {
    id: 3,
    at: '2026-12-13T10:02:00Z',
    method: 'POST',
    url: '/v1/checkout',
    status: 400,
    ms: 2,
    req: { body: { card: 7 } },
    res: { headers: { 'content-type': 'application/problem+json' }, body: { status: 400, errors: [{ path: 'body.cartId', message: 'Required' }] } },
  },
];

function setup({ role = 'owner', data = linked }: { role?: Role; data?: Definition } = {}) {
  const puts: HttpRequest[] = [];
  let current = data;
  const api = makeApi({
    admin: adminRoutes({
      'GET /definition': () => current,
      'GET /scenarios': () => ({ active: {}, endpoints: [] }),
      'GET /stats': () => ({ requestsPerMinute: 0, total: 0, errors: 0, errorRate: 0, collections: {}, endpoints: [] }),
      'GET /requests': (request) => {
        const after = Number(new URLSearchParams(request.path.split('?')[1]).get('after') ?? '0');
        return log.filter((entry) => entry.id > after);
      },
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
        <MocksScreen backend={RUNNING} />
      </RoleProvider>
    </ToastProvider>,
    api,
  );
  return { puts };
}

const openChecks = async () => {
  await userEvent.click(await screen.findByRole('tab', { name: 'Checks' }));
};

describe('Mocks Checks (E5)', () => {
  it('AC-D1-63: lists the requests that broke the spec, newest first, and shows each request', async () => {
    setup();
    await openChecks();
    expect(screen.getByText(/^Checks the /)).toHaveTextContent('Checks the body and 1 required header of every request against openapi.yaml.');
    expect(screen.getByText('openapi.yaml · OpenAPI 3.1')).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Spec violations' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getAllByRole('cell').slice(1, 4).map((cell) => cell.textContent))).toEqual([
      ['body $.cartId', 'Required', '400'],
      ['header Idempotency-Key', 'This header is required.', '201'],
    ]);
    const show = within(rows[0] ?? table).getByRole('button', { name: /^Show the request at / });
    await userEvent.click(show);
    expect(show).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('POST /v1/checkout')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Request body at /)).toHaveTextContent('"card": 7');
  });

  it('AC-D1-64: Strict saves 400 for the route, and the route can follow the backend again', async () => {
    const { puts } = setup();
    await openChecks();
    const strict = screen.getByRole('switch', { name: 'Strict: respond 400 when a request breaks the spec' });
    expect(strict).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText(/only listed here/)).toHaveTextContent('Same as the backend.');
    await userEvent.click(strict);
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: /^Strict/ })).toHaveAttribute('aria-checked', 'true');
    });
    expect(JSON.parse(puts[0]?.body ?? '{}')).toMatchObject({ id: 'post.checkout', request: { invalidRequests: 'reject', missingHeaders: 'reject', headers: [{ name: 'Idempotency-Key' }] } });
    expect(await screen.findByText('Strict is on for POST /checkout.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: "Use the backend's setting" }));
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: /^Strict/ })).toHaveAttribute('aria-checked', 'false');
    });
    expect(JSON.parse(puts[1]?.body ?? '{}')).toMatchObject({ request: { invalidRequests: 'inherit', missingHeaders: 'inherit' } });
  });

  it('AC-D1-65: a viewer sees Strict but cannot change it', async () => {
    setup({ role: 'viewer' });
    await openChecks();
    expect(screen.getByRole('switch', { name: /^Strict/ })).toBeDisabled();
    expect(screen.queryByRole('button', { name: "Use the backend's setting" })).toBeNull();
  });

  it('AC-D1-66: without a linked OpenAPI file, Checks only says how to link one', async () => {
    setup({ data: { name: 'shop', endpoints: [checkout] } });
    await openChecks();
    expect(screen.getByText(/^No OpenAPI file is linked/)).toBeInTheDocument();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('table', { name: 'Spec violations' })).toBeNull();
    await userEvent.click(within(screen.getByRole('region', { name: 'OpenAPI validation' })).getByRole('button', { name: 'Import a file…' }));
    expect(await screen.findByRole('radio', { name: 'Import a file' })).toBeChecked();
  });

  it('AC-D1-67: a route the linked file does not describe is not checked', async () => {
    setup({ data: { ...linked, endpoints: [{ id: 'get.ping', type: 'static', method: 'GET', path: '/ping' }] } });
    await openChecks();
    expect(screen.getByText('This route is not in openapi.yaml, so its requests are not checked.')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
