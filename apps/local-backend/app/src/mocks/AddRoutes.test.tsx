import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { WEB_CAPABILITIES } from '../api/client';
import type { Role } from '../api/team';
import type { Definition, EndpointDef, HttpRequest, ImportPreview } from '../api/types';
import { ToastProvider } from '../components/Toast';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, RUNNING } from '../test/fakeApi';
import { MocksScreen } from './MocksScreen';

const orders: EndpointDef = {
  id: 'post.orders',
  type: 'static',
  method: 'POST',
  path: '/orders',
  status: 201,
  body: { id: 1 },
  importedFrom: 'openapi.yaml#createOrder',
};
const definition: Definition = {
  name: 'shop',
  collections: [{ name: 'products', fields: [{ name: 'title', type: 'string' }] }],
  endpoints: [orders],
};

const entry = (id: string, method = 'GET', extra: Record<string, unknown> = {}) => ({ id, method, path: `/${id}`, tags: ['pets'], ...extra });
const preview: ImportPreview = {
  source: 'petstore.json',
  format: 'swagger-2.0',
  hash: 'abc123',
  title: 'Pet Shop',
  total: 4,
  byTag: { pets: 3, photos: 1 },
  warnings: ['Webhooks are not supported and were skipped.'],
  firstImport: false,
  diff: {
    added: [entry('listStores'), entry('addStore', 'POST')],
    removed: [entry('deletePet', 'DELETE')],
    changed: [entry('listPets', 'GET', { customized: true, changes: ['scenario added: 429 tooManyRequests'] })],
    unchanged: [entry('same')],
    skipped: [{ id: 'dup', method: 'GET', path: '/dup', reason: 'taken' }],
  },
};

function setup({ role = 'owner', web = false, data = definition }: { role?: Role; web?: boolean; data?: Definition } = {}) {
  const calls = { posts: [] as HttpRequest[], puts: [] as HttpRequest[], previews: [] as HttpRequest[], applies: [] as HttpRequest[] };
  let current = data;
  const api = makeApi({
    ...(web ? { capabilities: WEB_CAPABILITIES } : {}),
    pickApiFile: () => Promise.resolve({ name: 'petstore.json', text: '{"swagger":"2.0"}' }),
    admin: adminRoutes({
      'GET /definition': () => current,
      'GET /scenarios': () => ({ active: {}, endpoints: [] }),
      'GET /stats': () => ({ requestsPerMinute: 0, total: 0, errors: 0, errorRate: 0, collections: {}, endpoints: [] }),
      'GET /requests': () => [],
      'GET /users': () => ({ users: [], total: 0, skip: 0, limit: 100 }),
      'POST /endpoints': (request) => {
        calls.posts.push(request);
        current = { ...current, endpoints: [...(current.endpoints ?? []), JSON.parse(request.body ?? '{}') as EndpointDef] };
        return { ok: true };
      },
      'PUT /endpoints/:id': (request, params) => {
        calls.puts.push(request);
        const next = JSON.parse(request.body ?? '{}') as EndpointDef;
        current = { ...current, endpoints: (current.endpoints ?? []).map((item) => (item.id === params.id ? next : item)) };
        return { ok: true };
      },
      'POST /import/preview': (request) => {
        calls.previews.push(request);
        const body = JSON.parse(request.body ?? '{}') as { name?: string };
        return body.name === 'pasted cURL' ? { ...preview, source: 'pasted cURL', format: 'curl', total: 1, byTag: { untagged: 1 }, warnings: [], diff: { ...preview.diff, added: [entry('ping')], removed: [], changed: [], unchanged: [], skipped: [] } } : preview;
      },
      'POST /import/apply': (request) => {
        calls.applies.push(request);
        return { ok: true, applied: { added: ['listStores'], removed: ['deletePet'], taken: [], kept: ['listPets'], merged: [] }, notes: [], warnings: [] };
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
  return { calls };
}

const bodyOf = (request: HttpRequest | undefined): Record<string, unknown> => JSON.parse(request?.body ?? '{}') as Record<string, unknown>;
const panel = () => screen.getByRole('region', { name: 'Add routes' });
/** The preview's summary line, which holds the count, the source and the format. */
const summary = (start: string) => (_content: string, element: Element | null) => element?.tagName === 'P' && element.textContent.startsWith(start);

/** Import a file sits in the Routes header's ⋯ menu (UX-7). */
async function openImport() {
  await userEvent.click(await screen.findByRole('button', { name: 'More route actions' }));
  await userEvent.click(screen.getByRole('menuitem', { name: 'Import a file…' }));
}

describe('Mocks Add routes (E6)', () => {
  it('AC-D1-68: New route starts from a kind, then method and path, and adds the route inline', async () => {
    const { calls } = setup();
    await userEvent.click((await screen.findAllByRole('button', { name: 'New route' }))[0] ?? document.body);
    expect(panel()).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'New route' })).toBeChecked();
    const kinds = within(screen.getByRole('group', { name: 'What should it do?' })).getAllByRole('radio');
    expect(kinds.map((kind) => kind.getAttribute('value'))).toEqual(['crud', 'static', 'auth', 'users', 'upload', 'download', 'handler', 'graphql', 'websocket', 'sse']);
    expect(screen.getByRole('radio', { name: 'Serve a table' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'WebSocket' })).toHaveAccessibleDescription('Two-way messages with your app.');
    await userEvent.click(screen.getByRole('radio', { name: 'WebSocket' }));
    expect(screen.getByText('What it does with a message')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Fixed response' }));
    expect(screen.queryByText('What it does with a message')).toBeNull();
    const path = screen.getByPlaceholderText('/products/:id');
    await userEvent.clear(path);
    await userEvent.click(screen.getByRole('button', { name: 'Add route' }));
    expect(screen.getByRole('status')).toHaveTextContent('1 field needs a fix.');
    expect(screen.getByText('A path starts with "/" and has no spaces, "?" or "#".')).toBeInTheDocument();
    expect(calls.posts).toHaveLength(0);
    await userEvent.type(path, '/ping');
    await userEvent.click(screen.getByRole('button', { name: 'Add route' }));
    await waitFor(() => {
      expect(calls.posts).toHaveLength(1);
    });
    expect(bodyOf(calls.posts[0])).toMatchObject({ id: 'get.ping', type: 'static', method: 'GET', path: '/ping' });
    expect(await screen.findByRole('heading', { level: 2, name: 'GET /ping' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Add routes' })).toBeNull();
    expect(screen.getByRole('option', { name: /^GET \/ping/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('AC-D1-69: Edit and Duplicate use the same form in place of the route', async () => {
    const { calls } = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit POST /orders' }));
    const edit = screen.getByRole('form', { name: 'Edit POST /orders' });
    expect(within(edit).getByRole('radio', { name: 'Fixed response' })).toBeChecked();
    expect(within(edit).getByPlaceholderText('/products/:id')).toHaveValue('/orders');
    await userEvent.type(within(edit).getByRole('textbox', { name: /^Note/ }), 'Places an order');
    await userEvent.click(within(edit).getByRole('button', { name: 'Save route' }));
    await waitFor(() => {
      expect(calls.puts).toHaveLength(1);
    });
    expect(bodyOf(calls.puts[0])).toMatchObject({ id: 'post.orders', summary: 'Places an order', importedFrom: 'openapi.yaml#createOrder' });
    expect(await screen.findByRole('heading', { level: 2, name: 'POST /orders' })).toBeInTheDocument();

    fireEvent.contextMenu(screen.getByRole('option', { name: /^POST \/orders/ }), { clientX: 5, clientY: 5 });
    await userEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    const copy = screen.getByRole('form', { name: 'Duplicate route' });
    expect(within(copy).getByPlaceholderText('/products/:id')).toHaveValue('/orders-copy');
    await userEvent.click(within(copy).getByRole('button', { name: 'Add route' }));
    await waitFor(() => {
      expect(calls.posts).toHaveLength(1);
    });
    expect(bodyOf(calls.posts[0])).toMatchObject({ id: 'post.orders-copy', path: '/orders-copy' });
    expect(bodyOf(calls.posts[0])).not.toHaveProperty('importedFrom');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit POST /orders-copy' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close Edit' }));
    expect(screen.getByRole('heading', { level: 2, name: 'POST /orders-copy' })).toBeInTheDocument();
  });

  it('AC-D1-70: Import a file previews what is added, changed and deleted, then applies the choices', async () => {
    const { calls } = setup();
    await openImport();
    expect(screen.getByRole('radio', { name: 'Import a file' })).toBeChecked();
    await userEvent.click(within(panel()).getByRole('button', { name: 'Choose a file…' }));
    expect(await screen.findByText(summary('4 routes from'))).toHaveTextContent('4 routes from petstore.json (Swagger 2.0)');
    expect(bodyOf(calls.previews[0])).toEqual({ name: 'petstore.json', text: '{"swagger":"2.0"}' });
    expect(within(screen.getByRole('table', { name: 'Routes per tag' })).getByText('photos')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Warnings' })).getByText('Webhooks are not supported and were skipped.')).toBeInTheDocument();
    const added = screen.getByRole('region', { name: 'New routes' });
    expect(within(added).getByRole('checkbox', { name: 'Add GET /listStores' })).toBeChecked();
    await userEvent.click(within(added).getByRole('checkbox', { name: 'Add POST /addStore' }));
    const changed = screen.getByRole('region', { name: 'Changed routes' });
    expect(within(changed).getByText('you edited it')).toBeInTheDocument();
    expect(within(changed).getByText('scenario added: 429 tooManyRequests')).toBeInTheDocument();
    expect(within(changed).getByRole('combobox', { name: 'What to do with GET /listPets' })).toHaveValue('keep-mine');
    await userEvent.click(within(changed).getByRole('button', { name: 'Merge for all' }));
    const removed = screen.getByRole('region', { name: 'Routes not in the file any more' });
    expect(within(removed).getByRole('checkbox', { name: 'Delete DELETE /deletePet' })).not.toBeChecked();
    await userEvent.click(within(removed).getByRole('button', { name: 'Delete all' }));
    expect(screen.getByText(/^Left out because another route already handles it/)).toHaveTextContent('GET /dup');
    expect(screen.getByText('1 route is the same as before.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Apply (1 added, 1 changed, 1 deleted)' }));
    await waitFor(() => {
      expect(calls.applies).toHaveLength(1);
    });
    expect(bodyOf(calls.applies[0])).toEqual({
      name: 'petstore.json',
      text: '{"swagger":"2.0"}',
      expectHash: 'abc123',
      choices: { add: { listStores: true, addStore: false }, remove: { deletePet: true }, change: { listPets: 'merge' } },
    });
    expect(await screen.findByText('Imported: 1 added, 0 changed, 1 removed.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Add routes' })).toBeNull();
  });

  it('AC-D1-71: Import a file reads an address, Back returns to the source, and the web app takes a dropped file', async () => {
    const { calls } = setup({ web: true });
    await openImport();
    expect(within(panel()).getByRole('region', { name: 'Drop an API file here' })).toBeInTheDocument();
    await userEvent.type(within(panel()).getByRole('textbox', { name: 'From URL' }), 'https://example.com/openapi.json');
    await userEvent.click(within(panel()).getByRole('button', { name: 'Preview' }));
    expect(await screen.findByRole('region', { name: 'New routes' })).toBeInTheDocument();
    expect(bodyOf(calls.previews[0])).toEqual({ url: 'https://example.com/openapi.json' });
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(within(panel()).getByRole('button', { name: 'Choose a file…' })).toBeInTheDocument();
    const file = new File(['{"openapi":"3.1.0"}'], 'api.json', { type: 'application/json' });
    fireEvent.drop(within(panel()).getByRole('region', { name: 'Drop an API file here' }), { dataTransfer: { files: [file] } });
    await waitFor(() => {
      expect(calls.previews).toHaveLength(2);
    });
    expect(bodyOf(calls.previews[1])).toEqual({ name: 'api.json', text: '{"openapi":"3.1.0"}' });
  });

  it('AC-D1-72: Paste cURL reads the commands with the same preview', async () => {
    const { calls } = setup();
    await userEvent.click((await screen.findAllByRole('button', { name: 'New route' }))[0] ?? document.body);
    await userEvent.click(screen.getByRole('radio', { name: 'Paste cURL' }));
    const box = screen.getByRole('textbox', { name: 'cURL commands' });
    fireEvent.change(box, { target: { value: "curl 'https://api.example.com/ping'" } });
    await userEvent.click(within(panel()).getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText(summary('1 route from'))).toHaveTextContent('1 route from pasted cURL (cURL commands)');
    expect(bodyOf(calls.previews[0])).toEqual({ name: 'pasted cURL', text: "curl 'https://api.example.com/ping'" });
    await userEvent.click(screen.getByRole('button', { name: 'Apply (1 added, 0 changed, 0 deleted)' }));
    await waitFor(() => {
      expect(calls.applies).toHaveLength(1);
    });
  });

  it('AC-D1-73: pasting a cURL command in Mocks opens Paste cURL, already read; not in a field, and not for a viewer', async () => {
    const { calls } = setup();
    const row = await screen.findByRole('option', { name: /^POST \/orders/ });
    fireEvent.paste(row, { clipboardData: { getData: () => "curl -X POST 'https://api.example.com/ping'" } });
    expect(await screen.findByText(summary('1 route from pasted cURL'))).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Paste cURL' })).toBeChecked();
    expect(bodyOf(calls.previews[0])).toMatchObject({ name: 'pasted cURL', text: "curl -X POST 'https://api.example.com/ping'" });
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    const box = screen.getByRole('textbox', { name: 'cURL commands' });
    expect(box).toHaveValue("curl -X POST 'https://api.example.com/ping'");
    fireEvent.paste(box, { clipboardData: { getData: () => 'curl https://other.example.com' } });
    expect(calls.previews).toHaveLength(1);
    fireEvent.paste(row, { clipboardData: { getData: () => 'not a command' } });
    expect(calls.previews).toHaveLength(1);
  });

  it('AC-D1-74: a viewer pasting a cURL command gets nothing opened', async () => {
    const { calls } = setup({ role: 'viewer' });
    const row = await screen.findByRole('option', { name: /^POST \/orders/ });
    fireEvent.paste(row, { clipboardData: { getData: () => 'curl https://api.example.com/ping' } });
    expect(screen.queryByRole('region', { name: 'Add routes' })).toBeNull();
    expect(calls.previews).toHaveLength(0);
  });

  it('AC-D1-75: closing Add routes goes back to the selected route', async () => {
    setup();
    await userEvent.click((await screen.findAllByRole('button', { name: 'New route' }))[0] ?? document.body);
    expect(screen.getByRole('heading', { level: 2, name: 'Add routes' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Close Add routes' }));
    expect(screen.getByRole('heading', { level: 2, name: 'POST /orders' })).toBeInTheDocument();
    await openImport();
    await userEvent.click(within(panel()).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('region', { name: 'Add routes' })).toBeNull();
  });
});
