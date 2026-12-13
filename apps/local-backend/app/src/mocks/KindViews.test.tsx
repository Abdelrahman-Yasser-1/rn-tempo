import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Role } from '../api/team';
import type { Definition, EndpointDef, HttpRequest } from '../api/types';
import { ToastProvider } from '../components/Toast';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, reply, renderWithApi, RUNNING } from '../test/fakeApi';
import { MocksScreen } from './MocksScreen';

const capture = { id: 'hook.stripe', type: 'inbox', method: 'ANY', path: '/hooks/stripe', status: 202 } as unknown as EndpointDef;
const definition: Definition = {
  name: 'shop',
  basePath: '/api',
  endpoints: [
    { id: 'live.orders', type: 'websocket', method: 'GET', path: '/live/orders', onConnect: { type: 'hello' } },
    { id: 'events', type: 'sse', method: 'GET', path: '/events' },
    { id: 'gql', type: 'graphql', method: 'POST', path: '/graphql', schema: { source: 'sdl', sdl: 'type Query { products: [Product] }' } },
    capture,
    { id: 'get.products', type: 'static', method: 'GET', path: '/products' },
  ],
};

const minutesAgo = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();
const clients = [
  { id: 'c1', user: 'emily', connectedAt: minutesAgo(12), ipHash: 'ab12cd', messagesIn: 2, messagesOut: 5 },
  { id: 'c2', connectedAt: minutesAgo(4), ipHash: 'ef34gh', messagesIn: 0, messagesOut: 1 },
];
const messages = [
  { at: '2026-12-13T10:20:14.000Z', direction: 'in', clientId: 'c1', text: 'ping' },
  { at: '2026-12-13T10:24:31.000Z', direction: 'out', event: 'order.status', text: '{"id":"ord_311","status":"shipped"}' },
];
const captured = [{ id: 4, endpointId: 'hook.stripe', at: '2026-12-13T10:00:00.000Z', method: 'POST', path: '/api/hooks/stripe', size: 26, status: 202 }];
const detail = {
  ...captured[0],
  query: 'attempt=1',
  headers: { 'content-type': 'application/json', 'stripe-signature': '****9f2a' },
  body: '{"type":"payment.succeeded"}',
  encoding: 'utf8',
  curl: "curl -X POST 'https://localhost:8556/api/hooks/stripe?attempt=1'",
};

interface Calls {
  sends: HttpRequest[];
  drops: HttpRequest[];
  puts: HttpRequest[];
  schemas: HttpRequest[];
  tokens: string[];
  clears: HttpRequest[];
  replays: HttpRequest[];
  inbox: HttpRequest[];
}

function setup({ role = 'owner' }: { role?: Role } = {}) {
  const calls: Calls = { sends: [], drops: [], puts: [], schemas: [], tokens: [], clears: [], replays: [], inbox: [] };
  let current = definition;
  let entries = captured;
  const api = makeApi({
    admin: adminRoutes({
      'GET /definition': () => current,
      'GET /scenarios': () => ({ active: {}, endpoints: [] }),
      'GET /stats': () => ({ requestsPerMinute: 0, total: 0, errors: 0, errorRate: 0, collections: {}, endpoints: [] }),
      'GET /users': () => ({ users: [{ id: 7, username: 'emily', disabled: false }], total: 1, skip: 0, limit: 100 }),
      'POST /users/:id/token': (_request, params) => {
        calls.tokens.push(params.id ?? '');
        return { accessToken: 'test.access.token.for.emily', expiresInMins: 60 };
      },
      'GET /realtime/:id/clients': () => ({ type: 'websocket', clients }),
      'GET /realtime/:id/messages': () => ({ messages }),
      'POST /realtime/:id/send': (request) => {
        calls.sends.push(request);
        return { sent: request.body?.includes('clientId') === true ? 1 : 2 };
      },
      'DELETE /realtime/:id/clients/:clientId': (request) => {
        calls.drops.push(request);
        return { ok: true };
      },
      'PUT /endpoints/:id': (request, params) => {
        calls.puts.push(request);
        const next = JSON.parse(request.body ?? '{}') as EndpointDef;
        current = { ...current, endpoints: (current.endpoints ?? []).map((item) => (item.id === params.id ? next : item)) };
        return { ok: true };
      },
      'POST /runner/graphql-schema': (request) => {
        calls.schemas.push(request);
        return {
          sdl: 'type Query {\n  products: [Product]\n}\n\ntype Subscription {\n  productAdded: Product\n}',
          operations: { query: ['products'], mutation: [], subscription: ['productAdded'] },
          typeCount: 9,
        };
      },
      'GET /inbox': (request) => {
        calls.inbox.push(request);
        return { entries, count: entries.length, bytes: 26 };
      },
      'GET /inbox/:id': () => detail,
      'POST /inbox/:id/replay': (request) => {
        calls.replays.push(request);
        return { status: 204, body: '' };
      },
      'DELETE /inbox': (request) => {
        calls.clears.push(request);
        const deleted = entries.length;
        entries = [];
        return { deleted };
      },
    }),
    tryIt: vi.fn(() => Promise.resolve({ ...reply({ data: { products: [{ id: 1 }] } }), ms: 9 })),
  });
  renderWithApi(
    <ToastProvider label="Notices" dismissLabel="Dismiss">
      <RoleProvider role={role}>
        <MocksScreen backend={RUNNING} />
      </RoleProvider>
    </ToastProvider>,
    api,
  );
  return { api, calls };
}

const choose = async (name: RegExp) => {
  await userEvent.click(await screen.findByRole('option', { name }));
};
const views = () => within(screen.getByRole('tablist', { name: 'Route views' }).parentElement ?? document.body).getAllByRole('tab').map((tab) => tab.textContent);
const body = (request: HttpRequest | undefined): unknown => JSON.parse(request?.body ?? '{}');

const writeText = vi.fn(() => Promise.resolve());
Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
beforeEach(() => {
  document.documentElement.dataset.os = 'macos';
});
afterEach(() => {
  delete document.documentElement.dataset.os;
  writeText.mockClear();
});

describe('Mocks, other kinds (E7)', () => {
  it('AC-D1-84: a WebSocket route opens on Live with its clients, what it sends on connect and the recent messages', async () => {
    setup();
    expect(await screen.findByText('2 clients connected · 2 recent messages')).toBeInTheDocument();
    expect(views()).toEqual(['Live', 'Request', 'Responses']);
    expect(screen.getByRole('tab', { name: 'Live' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('button', { name: /^Live / })).toBeNull();
    const list = screen.getByRole('list', { name: 'Connected clients' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('emily');
    expect(rows[0]).toHaveTextContent('c1 · #ab12cd · 2 in · 5 out');
    expect(rows[0]).toHaveTextContent('12m');
    expect(rows[1]).toHaveTextContent('c2');
    expect(screen.getByRole('textbox', { name: 'Welcome message' })).toHaveValue('{\n  "type": "hello"\n}');
    const log = within(screen.getByRole('list', { name: 'Recent messages' })).getAllByRole('listitem');
    expect(log[0]).toHaveTextContent('↓ to allorder.status · {"id":"ord_311","status":"shipped"}');
    expect(log[1]).toHaveTextContent('↑ emilyping');
  });

  it('AC-D1-85: sends a message to all clients or one, as JSON or text with an event name, with ⌘↵', async () => {
    const { calls } = setup();
    const form = await screen.findByRole('form', { name: 'Send a message' });
    await screen.findByRole('option', { name: 'All 2 clients' });
    expect(within(form).getByRole('button', { name: /^Send/ })).toBeDisabled();
    fireEvent.change(within(form).getByRole('textbox', { name: 'Message' }), { target: { value: '{"type":"order.status"}' } });
    await userEvent.type(within(form).getByRole('textbox', { name: 'Event name' }), 'order');
    await userEvent.click(within(form).getByRole('textbox', { name: 'Message' }));
    await userEvent.keyboard('{Meta>}{Enter}{/Meta}');
    expect(await within(form).findByText('Sent to 2 clients.')).toBeInTheDocument();
    expect(calls.sends[0]?.path).toBe('/realtime/live.orders/send');
    expect(body(calls.sends[0])).toEqual({ data: { type: 'order.status' }, event: 'order' });

    fireEvent.change(within(form).getByRole('textbox', { name: 'Message' }), { target: { value: 'not json' } });
    await userEvent.click(within(form).getByRole('button', { name: /^Send/ }));
    expect(within(form).getByRole('alert')).toHaveTextContent('The message is not valid JSON. Pick Text to send it as text.');
    expect(calls.sends).toHaveLength(1);
    await userEvent.selectOptions(within(form).getByRole('combobox', { name: 'Message format' }), 'Text');
    await userEvent.selectOptions(within(form).getByRole('combobox', { name: 'Send to' }), 'emily');
    await userEvent.click(within(form).getByRole('button', { name: /^Send/ }));
    expect(await within(form).findByText('Sent to 1 client.')).toBeInTheDocument();
    expect(body(calls.sends[1])).toEqual({ data: 'not json', event: 'order', clientId: 'c1' });
  });

  it('AC-D1-86: Disconnect asks first, and only then closes the client’s connection', async () => {
    const { calls } = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Disconnect emily' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Disconnect emily?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(calls.drops).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect emily' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Disconnect' }));
    expect(await screen.findByText('Disconnected emily.')).toBeInTheDocument();
    expect(calls.drops[0]?.path).toBe('/realtime/live.orders/clients/c1');
  });

  it('AC-D1-87: the welcome message saves to backend.json as JSON or text, and emptying it removes it', async () => {
    const { calls } = setup();
    const welcome = await screen.findByRole('textbox', { name: 'Welcome message' });
    fireEvent.change(welcome, { target: { value: '{"type":' } });
    expect(screen.getByRole('alert')).toHaveTextContent('not valid JSON');
    const unsaved = screen.getByRole('group', { name: 'Unsaved welcome message' });
    expect(within(unsaved).getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Welcome message format' }), 'Text');
    fireEvent.change(welcome, { target: { value: 'welcome aboard' } });
    await userEvent.click(within(unsaved).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved what /live/orders sends on connect.')).toBeInTheDocument();
    expect(calls.puts[0]?.path).toBe('/endpoints/live.orders');
    expect(body(calls.puts[0])).toMatchObject({ id: 'live.orders', type: 'websocket', onConnect: 'welcome aboard' });
    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Welcome message' })).toHaveValue('welcome aboard');
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Welcome message' }), { target: { value: '' } });
    await userEvent.click(within(screen.getByRole('group', { name: 'Unsaved welcome message' })).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(calls.puts).toHaveLength(2);
    });
    expect(body(calls.puts[1])).not.toHaveProperty('onConnect');
  });

  it('AC-D1-88: a server events route is the same, send only; a viewer watches but cannot send or disconnect', async () => {
    setup({ role: 'viewer' });
    await choose(/^GET \/events/);
    expect(screen.getByRole('heading', { level: 2, name: 'GET /events' })).toBeInTheDocument();
    expect(screen.getByText(/^Server events/)).toBeInTheDocument();
    expect(views()).toEqual(['Live', 'Request', 'Responses']);
    expect(await screen.findByRole('list', { name: 'Connected clients' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Welcome message' })).toBeNull();
    expect(screen.queryByRole('form', { name: 'Send a message' })).toBeNull();
    expect(screen.getByText('Sending a message needs the editor role.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Disconnect/ })).toBeNull();
    expect(screen.getByRole('list', { name: 'Recent messages' })).toBeInTheDocument();
  });

  it('AC-D1-89: a GraphQL route reads its schema, then runs an operation with variables, signed in as an app user', async () => {
    const { api, calls } = setup();
    await choose(/^POST \/graphql/);
    expect(views()).toEqual(['Query', 'Request', 'Responses']);
    const schema = await screen.findByRole('complementary', { name: 'Schema' });
    expect(await within(schema).findByText('9 types')).toBeInTheDocument();
    expect(body(calls.schemas[0])).toEqual({ request: { method: 'POST', url: 'https://localhost:8556/api/graphql', headers: [] } });
    const operations = within(within(schema).getByRole('list', { name: 'Operations' })).getAllByRole('listitem');
    expect(operations.map((item) => item.textContent)).toEqual(['productsquery', 'productAddedsubscription']);
    expect(within(schema).getByLabelText('Schema definition')).toHaveTextContent('type Subscription');

    const form = screen.getByRole('form', { name: 'GraphQL operation' });
    fireEvent.change(within(form).getByRole('textbox', { name: 'Operation' }), { target: { value: 'query P($n: Int) { products(limit: $n) { id } }' } });
    fireEvent.change(within(form).getByRole('textbox', { name: 'Variables (JSON, optional)' }), { target: { value: '{' } });
    await userEvent.click(within(form).getByRole('button', { name: /^Run/ }));
    expect(within(form).getByRole('alert')).toHaveTextContent('The variables are not valid JSON.');
    expect(api.tryIt).not.toHaveBeenCalled();
    fireEvent.change(within(form).getByRole('textbox', { name: 'Variables (JSON, optional)' }), { target: { value: '{"n":1}' } });
    await userEvent.selectOptions(within(form).getByRole('combobox', { name: 'Act as' }), 'emily');
    await waitFor(() => {
      expect(within(form).getByRole('textbox', { name: 'Bearer token' })).toHaveValue('test.access.token.for.emily');
    });
    expect(calls.tokens).toEqual(['7']);
    await userEvent.click(within(form).getByRole('textbox', { name: 'Operation' }));
    await userEvent.keyboard('{Meta>}{Enter}{/Meta}');
    const result = await screen.findByRole('region', { name: 'Result' });
    expect(await within(result).findByLabelText('Response body')).toHaveTextContent('"products"');
    expect(within(result).getByText('200')).toBeInTheDocument();
    expect(api.tryIt).toHaveBeenCalledWith('/work/shop', {
      method: 'POST',
      path: '/api/graphql',
      headers: [
        ['content-type', 'application/json'],
        ['authorization', 'Bearer test.access.token.for.emily'],
      ],
      body: '{"query":"query P($n: Int) { products(limit: $n) { id } }","variables":{"n":1}}',
    });
    await userEvent.click(within(schema).getByRole('button', { name: 'Reload' }));
    await waitFor(() => {
      expect(calls.schemas).toHaveLength(2);
    });
    expect(body(calls.schemas[1])).toMatchObject({ request: { headers: [{ name: 'Authorization', value: 'Bearer test.access.token.for.emily' }] } });
  });

  it('AC-D1-90: GraphQL lists the subscribed clients and their messages; a viewer sees the written schema and cannot sign in', async () => {
    const { calls } = setup({ role: 'viewer' });
    await choose(/^POST \/graphql/);
    const subscriptions = await screen.findByRole('region', { name: 'Subscriptions' });
    expect(await within(subscriptions).findByText('Subscriptions · 2 clients connected · 2 recent messages')).toBeInTheDocument();
    expect(within(subscriptions).getByRole('list', { name: 'Recent messages' })).toBeInTheDocument();
    expect(within(subscriptions).queryByRole('form')).toBeNull();
    const schema = screen.getByRole('complementary', { name: 'Schema' });
    expect(within(schema).getByLabelText('Schema definition')).toHaveTextContent('type Query { products: [Product] }');
    expect(within(schema).getByText('Reading the schema from the running route needs the editor role.')).toBeInTheDocument();
    expect(calls.schemas).toHaveLength(0);
    expect(screen.getByRole('combobox', { name: 'Act as' })).toBeDisabled();
  });

  it('AC-D1-91: a capture route lists what it caught; a request opens with headers and body, copies as cURL and replays', async () => {
    const { calls } = setup();
    await choose(/^ANY \/hooks\/stripe/);
    expect(views()).toEqual(['Captured', 'Request']);
    expect(screen.getByText('Capture · 0 hits')).toBeInTheDocument();
    expect(await screen.findByText('1 captured request · responds 202')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Capture address' })).toHaveValue('https://localhost:8556/api/hooks/stripe');
    expect(calls.inbox[0]?.path).toBe('/inbox?endpoint=hook.stripe');
    await userEvent.click(screen.getByRole('button', { name: 'Copy address' }));
    expect(writeText).toHaveBeenCalledWith('https://localhost:8556/api/hooks/stripe');
    const table = screen.getByRole('table', { name: 'Captured requests' });
    await userEvent.click(within(table).getByRole('button', { name: 'Open POST /api/hooks/stripe #4' }));
    const opened = await screen.findByRole('region', { name: 'Captured request' });
    expect(within(opened).getByRole('heading', { level: 3 })).toHaveTextContent('POST /api/hooks/stripe?attempt=1');
    expect(within(within(opened).getByRole('table', { name: 'Captured headers' })).getByText('****9f2a')).toBeInTheDocument();
    expect(within(opened).getByRole('textbox', { name: 'Captured body' })).toHaveValue('{\n  "type": "payment.succeeded"\n}');
    await userEvent.click(within(opened).getByRole('checkbox', { name: 'Raw' }));
    expect(within(opened).getByLabelText('Raw body')).toHaveTextContent('{"type":"payment.succeeded"}');
    await userEvent.click(within(opened).getByRole('button', { name: 'Copy as cURL' }));
    expect(writeText).toHaveBeenLastCalledWith(detail.curl);
    const replay = within(opened).getByRole('form', { name: 'Replay' });
    await userEvent.type(within(replay).getByRole('textbox', { name: 'Send it to' }), 'http://localhost:3000/hook');
    await userEvent.click(within(replay).getByRole('button', { name: 'Replay' }));
    expect(await within(opened).findByText('The receiver responded 204.')).toBeInTheDocument();
    expect(calls.replays[0]?.path).toBe('/inbox/4/replay');
    expect(body(calls.replays[0])).toEqual({ url: 'http://localhost:3000/hook' });
  });

  it('AC-D1-92: Clear asks first and clears only this route’s requests; a viewer sees the list but cannot open or clear it', async () => {
    const { calls } = setup();
    await choose(/^ANY \/hooks\/stripe/);
    await screen.findByText('1 captured request · responds 202');
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Clear 1 captured request?' });
    expect(dialog).toHaveTextContent('This cannot be undone.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear' }));
    expect(await screen.findByText('Cleared 1 captured request.')).toBeInTheDocument();
    expect(calls.clears[0]?.path).toBe('/inbox?endpoint=hook.stripe');
    expect(await screen.findByText('Nothing was captured yet.')).toBeInTheDocument();
  });

  it('AC-D1-93: a viewer reads the capture list without Open or Clear, and the route menu has no Send for these kinds', async () => {
    setup({ role: 'viewer' });
    await choose(/^ANY \/hooks\/stripe/);
    expect(await screen.findByRole('table', { name: 'Captured requests' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Open/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
    expect(screen.getByText('Opening a captured request needs the editor role, since its body is kept as sent.')).toBeInTheDocument();
    for (const name of [/^ANY \/hooks\/stripe/, /^POST \/graphql/]) {
      fireEvent.contextMenu(screen.getByRole('option', { name }), { clientX: 10, clientY: 10 });
      expect(screen.queryByRole('menuitem', { name: 'Send' })).toBeNull();
      expect(screen.getByRole('menuitem', { name: 'Copy URL' })).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
    }
  });

  it('AC-D1-94: choosing a REST route after a kind shows its Request, and a kind route opens on its own view again', async () => {
    setup();
    await screen.findByRole('tab', { name: 'Live' });
    await choose(/^GET \/products/);
    expect(views()).toEqual(['Request', 'Responses', 'Try it', 'Checks']);
    expect(screen.getByRole('tab', { name: 'Request' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: 'Responses' }));
    await choose(/^POST \/graphql/);
    expect(screen.getByRole('tab', { name: 'Query' })).toHaveAttribute('aria-selected', 'true');
    await choose(/^GET \/live\/orders/);
    expect(screen.getByRole('tab', { name: 'Live' })).toHaveAttribute('aria-selected', 'true');
  });
});
