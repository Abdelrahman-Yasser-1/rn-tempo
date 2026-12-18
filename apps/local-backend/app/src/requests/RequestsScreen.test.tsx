import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  RunnerEnvironment,
  RunnerFolderSettings,
  RunnerHistoryEntry,
  RunnerRequest,
  RunnerResponse,
  RunnerRunReport,
  RunnerTree,
  SavedRequest,
} from '../api/admin-api.gen';
import type { HttpRequest } from '../api/types';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, reply, renderWithApi, type RouteHandler } from '../test/fakeApi';
import { observeWidth } from '../test/resize';

import { RequestsScreen } from './RequestsScreen';
import { requestEnvironmentMenu } from './EnvironmentMenu';

const BACKEND = '/work/shop';
const tree: RunnerTree = {
  collections: [
    {
      path: 'Shop',
      name: 'Shop',
      folders: [],
      requests: [
        {
          path: 'Shop/List products',
          name: 'List products',
          method: 'GET',
          url: '{{baseUrl}}/v1/products',
        },
      ],
    },
  ],
  problems: [],
};
const environments: RunnerEnvironment[] = [
  {
    name: 'Local',
    builtIn: true,
    variables: [{ name: 'baseUrl', value: 'https://127.0.0.1:8556' }],
  },
  {
    name: 'Staging',
    variables: [
      { name: 'baseUrl', value: 'https://staging.example.com' },
      { name: 'token', secret: true, hasValue: true },
    ],
  },
];
const saved: SavedRequest = {
  path: 'Shop/List products',
  name: 'List products',
  request: { method: 'GET', url: '{{baseUrl}}/v1/products?page=1', headers: [] },
};
const okResponse: RunnerResponse = {
  url: 'https://127.0.0.1:8556/v1/products',
  status: 200,
  statusText: 'OK',
  headers: [{ name: 'Content-Type', value: 'application/json' }],
  encoding: 'utf8',
  body: '[{"id":1}]',
  size: 10,
  truncated: false,
  timing: { totalMs: 12 },
  redirects: [],
  via: 'in-process',
};
const json = (request: HttpRequest): unknown => JSON.parse(request.body ?? '{}');

function setup(routes: Record<string, RouteHandler> = {}, role: 'viewer' | 'owner' = 'owner') {
  const history: RunnerHistoryEntry[] = [];
  const admin = adminRoutes({
    'GET /runner/requests': () => tree,
    'GET /runner/environments': () => ({ environments, problems: [] }),
    'GET /runner/history': () => history,
    'GET /runner/request': () => saved,
    'POST /runner/send': () => okResponse,
    'POST /runner/body-schema': () => ({}),
    ...routes,
  });
  const api = makeApi({ admin });
  renderWithApi(
    <RoleProvider role={role}>
      <RequestsScreen backend={BACKEND} />
    </RoleProvider>,
    api,
  );
  const calls = (method: string, path: string) =>
    vi
      .mocked(admin)
      .mock.calls.filter(
        ([, request]) => request.method === method && request.path.split('?')[0] === path,
      )
      .map(([, request]) => request);
  return { admin, api, calls };
}

const newRequest = () =>
  userEvent.click(
    within(screen.getByRole('navigation', { name: 'Collections' })).getByRole('button', {
      name: 'New request',
    }),
  );

beforeEach(() => {
  window.localStorage.clear();
});

/** The environment menu lives in the toolbar (UX-15): open it if it is closed, and give back its list. */
const environmentList = async (): Promise<HTMLElement> => {
  const open = screen.queryByRole('list', { name: 'Environments' });
  if (open !== null) return open;
  await userEvent.click(await screen.findByRole('button', { name: /^Environment:/ }));
  return screen.findByRole('list', { name: 'Environments' });
};

describe('Requests', () => {
  it('lists saved requests and environments, and opens a request in a tab', async () => {
    setup();
    const pane = screen.getByRole('navigation', { name: 'Collections' });
    await userEvent.click(await within(pane).findByRole('button', { name: /List products/ }));
    expect(await screen.findByRole('textbox', { name: 'URL' })).toHaveValue(
      '{{baseUrl}}/v1/products?page=1',
    );
    expect(within(pane).getByRole('button', { name: /List products/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByRole('tab', { name: /List products/ })).toBeInTheDocument();
    expect(
      within(await environmentList()).getByRole('button', {
        name: /Local/,
      }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('AC-M23: UX-15 below 960 px the list is one button away, and opening a request folds it again', async () => {
    setup();
    const runner = document.querySelector('.runner') as HTMLElement;
    const show = screen.getByRole('button', { name: 'Show collections' });
    expect(show).toHaveAttribute('aria-expanded', 'false');
    expect(runner).not.toHaveAttribute('data-list', 'open');
    await userEvent.click(show);
    expect(runner).toHaveAttribute('data-list', 'open');
    const pane = screen.getByRole('navigation', { name: 'Collections' });
    await userEvent.click(await within(pane).findByRole('button', { name: /List products/ }));
    await screen.findByRole('textbox', { name: 'URL' });
    expect(runner).not.toHaveAttribute('data-list', 'open');
  });

  it('names environment files it could not read', async () => {
    setup({
      'GET /runner/environments': () => ({
        environments,
        problems: [{ name: 'broken', message: 'Unexpected token' }],
      }),
    });
    await environmentList();
    expect(await screen.findByText('Could not read environments/broken.json.')).toBeInTheDocument();
    expect(
      within(await environmentList()).getByRole('button', {
        name: /Staging/,
      }),
    ).toBeInTheDocument();
  });

  it('sends the open request through the engine with the active environment and shows the response', async () => {
    const { calls } = setup();
    await newRequest();
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), {
      target: { value: '{{baseUrl}}/v1/products' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    const response = await screen.findByRole('region', { name: 'Response' });
    expect(await within(response).findByText('200 OK')).toBeInTheDocument();
    expect(within(response).getByText('12 ms')).toBeInTheDocument();
    expect(json(calls('POST', '/runner/send')[0] as HttpRequest)).toEqual({
      request: { method: 'GET', url: '{{baseUrl}}/v1/products', headers: [] },
      environment: 'Local',
    });
  });

  it('shows the engine’s error when a send fails', async () => {
    setup({
      'POST /runner/send': () => reply({ detail: 'connect ECONNREFUSED 127.0.0.1:9' }, 502),
    });
    await newRequest();
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('ECONNREFUSED');
  });

  it('says what each variable stands for, and warns about one with no value', async () => {
    setup();
    await newRequest();
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), {
      target: { value: '{{baseUrl}}/users/{{id}}' },
    });
    const chips = await screen.findByRole('list', { name: 'Variables in the URL' });
    expect(within(chips).getByText('baseUrl → https://127.0.0.1:8556')).toBeInTheDocument();
    expect(within(chips).getByText('id → not set in Local')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Before you send' })).toHaveTextContent(
      '{{id}} has no value in Local.',
    );
  });

  it('keeps the query parameters and the URL in step', async () => {
    setup();
    await newRequest();
    const url = screen.getByRole('textbox', { name: 'URL' });
    fireEvent.change(url, { target: { value: '{{baseUrl}}/s?q=shoes' } });
    expect(screen.getByRole('textbox', { name: 'Name 1' })).toHaveValue('q');
    expect(screen.getByRole('textbox', { name: 'Value 1' })).toHaveValue('shoes');
    fireEvent.change(screen.getByRole('textbox', { name: 'Value 1' }), {
      target: { value: 'boots' },
    });
    expect(url).toHaveValue('{{baseUrl}}/s?q=boots');
    await userEvent.click(screen.getByRole('checkbox', { name: 'On 1' }));
    expect(url).toHaveValue('{{baseUrl}}/s');
    expect(screen.getByRole('textbox', { name: 'Name 1' })).toHaveValue('q');
  });

  it('turns a pasted cURL command into the request and lists what it left out', async () => {
    const { calls } = setup({
      'POST /runner/parse-curl': () => ({
        request: {
          method: 'POST',
          url: 'https://api.example.com/items',
          headers: [{ name: 'Accept', value: 'application/json' }],
        },
        warnings: ['--compressed is not supported and was left out.'],
      }),
    });
    await newRequest();
    const url = screen.getByRole('textbox', { name: 'URL' });
    await userEvent.click(url);
    await userEvent.paste(
      "curl -X POST https://api.example.com/items -H 'Accept: application/json' --compressed",
    );
    await waitFor(() => {
      expect(url).toHaveValue('https://api.example.com/items');
    });
    expect(screen.getByRole('combobox', { name: 'Method' })).toHaveValue('POST');
    expect(screen.getByText('--compressed is not supported and was left out.')).toBeInTheDocument();
    expect(json(calls('POST', '/runner/parse-curl')[0] as HttpRequest)).toEqual({
      command:
        "curl -X POST https://api.example.com/items -H 'Accept: application/json' --compressed",
    });
  });

  it('copies the request as a cURL command, with its variables as written', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const command =
      "curl 'https://{{baseUrl}}/v1/products' \\\n  -H 'Authorization: Bearer {{token}}'";
    const { calls } = setup({
      'POST /runner/code': () => ({ target: 'curl', label: 'cURL', code: command }),
    });
    await newRequest();
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), {
      target: { value: '{{baseUrl}}/v1/products' },
    });
    // UX-15: Copy as cURL is in the Code menu; the URL bar holds Send, Save and Code only.
    const bar = screen.getByRole('textbox', { name: 'URL' }).closest('.runner-urlbar') as HTMLElement;
    expect(within(bar).getAllByRole('button').map((button) => button.firstChild?.textContent)).toEqual(['Send', 'Save', 'Code']);
    await userEvent.click(within(bar).getByRole('button', { name: 'Code' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /^Copy as cURL/ }));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(command);
    expect(json(calls('POST', '/runner/code')[0] as HttpRequest)).toEqual({
      request: { method: 'GET', url: '{{baseUrl}}/v1/products', headers: [] },
      target: 'curl',
    });

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'URL' }), {
      key: 'C',
      shiftKey: true,
      ctrlKey: true,
    });
    await waitFor(() => {
      expect(calls('POST', '/runner/code')).toHaveLength(2);
    });
  });

  it('says so when the clipboard refuses the cURL command', async () => {
    const writeText = vi.fn(() => Promise.reject(new Error('denied')));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    setup({ 'POST /runner/code': () => ({ target: 'curl', label: 'cURL', code: 'curl x' }) });
    await newRequest();
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), {
      target: { value: 'https://example.com' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Code' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /^Copy as cURL/ }));
    expect(await screen.findByRole('button', { name: 'Copy failed' })).toBeInTheDocument();
  });

  it('writes the request in another language, remembering the pick and keeping secrets', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { calls } = setup({
      'POST /runner/code': (request) => {
        const body = json(request) as { request: { url: string }; target: string };
        return {
          target: body.target,
          label: `${body.target} label`,
          code: `${body.target}:${body.request.url}`,
        };
      },
    });
    await newRequest();
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), {
      target: { value: '{{baseUrl}}/v1/products?t={{token}}' },
    });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'URL' }), {
      key: 'K',
      shiftKey: true,
      ctrlKey: true,
    });
    const sheet = await screen.findByRole('dialog');
    expect(await within(sheet).findByLabelText('Code')).toHaveTextContent(
      'curl:{{baseUrl}}/v1/products?t={{token}}',
    );

    await userEvent.click(within(sheet).getByRole('radio', { name: 'Python' }));
    expect(
      await within(sheet).findByText('python:{{baseUrl}}/v1/products?t={{token}}'),
    ).toBeInTheDocument();
    expect(within(sheet).getByText('python label')).toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole('checkbox', { name: 'Fill in variables' }));
    const filled = 'python:https://127.0.0.1:8556/v1/products?t={{token}}';
    expect(await within(sheet).findByText(filled)).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Copy' }));
    expect(await within(sheet).findByText('Copied.')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(filled);
    expect(json(calls('POST', '/runner/code').at(-1) as HttpRequest)).toEqual({
      request: {
        method: 'GET',
        url: 'https://127.0.0.1:8556/v1/products?t={{token}}',
        headers: [],
      },
      target: 'python',
    });

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Code' }));
    await userEvent.click(screen.getByRole('menuitem', { name: /^Other languages/ }));
    expect(
      within(await screen.findByRole('dialog')).getByRole('radio', { name: 'Python' }),
    ).toBeChecked();
  });

  it('runs a collection, re-runs what failed, exports JUnit and copies the CLI command', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const first: RunnerRunReport = {
      collection: 'Shop',
      environment: 'Local',
      startedAt: '2026-12-12T10:00:00.000Z',
      totalMs: 60,
      total: 2,
      passed: 1,
      failed: 1,
      results: [
        {
          path: 'Shop/List products',
          name: 'List products',
          method: 'GET',
          passed: true,
          status: 200,
          totalMs: 20,
          checks: [{ check: { source: 'status', op: 'equals', value: '200' }, passed: true }],
        },
        {
          path: 'Shop/Checkout',
          name: 'Checkout',
          method: 'POST',
          passed: false,
          status: 402,
          totalMs: 40,
          error: 'Answered 402 Payment Required.',
        },
      ],
    };
    const again: RunnerRunReport = {
      ...first,
      startedAt: '2026-12-12T10:01:00.000Z',
      totalMs: 30,
      total: 1,
      passed: 1,
      failed: 0,
      results: [
        {
          path: 'Shop/Checkout',
          name: 'Checkout',
          method: 'POST',
          passed: true,
          status: 201,
          totalMs: 30,
        },
      ],
    };
    let runs = 0;
    const { api, calls } = setup({
      'POST /runner/run': () => (runs++ === 0 ? first : again),
      'POST /runner/junit': () => ({ xml: '<testsuites/>' }),
    });
    vi.mocked(api.saveExport).mockResolvedValue('/tmp/Shop-run.xml');
    await userEvent.click(await screen.findByRole('button', { name: 'Run Shop' }));
    const report = await screen.findByRole('region', { name: 'Run of Shop' });
    expect(await within(report).findByText('Answered 402 Payment Required.')).toBeInTheDocument();
    expect(within(report).getByText('1 of 1')).toBeInTheDocument();
    expect(json(calls('POST', '/runner/run')[0] as HttpRequest)).toEqual({
      collection: 'Shop',
      environment: 'Local',
    });

    await userEvent.click(within(report).getByRole('button', { name: 'Re-run failed' }));
    await waitFor(() => {
      expect(within(report).queryByText('Answered 402 Payment Required.')).not.toBeInTheDocument();
    });
    expect(json(calls('POST', '/runner/run')[1] as HttpRequest)).toEqual({
      collection: 'Shop',
      environment: 'Local',
      only: ['Shop/Checkout'],
    });
    expect(within(report).getByRole('button', { name: 'Re-run failed' })).toBeDisabled();

    await userEvent.click(within(report).getByRole('button', { name: 'Export JUnit' }));
    expect(await within(report).findByText('Saved /tmp/Shop-run.xml.')).toBeInTheDocument();
    expect(api.saveExport).toHaveBeenCalledWith('Shop-run', 'xml', '<testsuites/>');
    expect(
      (json(calls('POST', '/runner/junit')[0] as HttpRequest) as { report: RunnerRunReport }).report
        .passed,
    ).toBe(2);

    await userEvent.click(within(report).getByRole('button', { name: 'Copy CLI command' }));
    expect(writeText).toHaveBeenCalledWith('mockyard run /work/shop Shop --junit report.xml');

    await userEvent.click(within(report).getByRole('button', { name: /List products/ }));
    expect(await screen.findByRole('textbox', { name: 'URL' })).toHaveValue(
      '{{baseUrl}}/v1/products?page=1',
    );
    expect(screen.queryByRole('region', { name: 'Run of Shop' })).not.toBeInTheDocument();
  });

  it('shows a live request a run skipped as skipped, not as a failure', async () => {
    const reason = 'A WebSocket stays open, so a run does not send it. Open it on its own.';
    const skippedRun: RunnerRunReport = {
      collection: 'Shop',
      environment: 'Local',
      startedAt: '2026-12-12T10:00:00.000Z',
      totalMs: 20,
      total: 2,
      passed: 1,
      failed: 0,
      skipped: 1,
      results: [
        {
          path: 'Shop/List products',
          name: 'List products',
          method: 'GET',
          passed: true,
          status: 200,
          totalMs: 20,
        },
        {
          path: 'Shop/Feed',
          name: 'Feed',
          method: 'WS',
          passed: false,
          skipped: true,
          error: reason,
        },
      ],
    };
    setup({ 'POST /runner/run': () => skippedRun });
    await userEvent.click(await screen.findByRole('button', { name: 'Run Shop' }));
    const report = await screen.findByRole('region', { name: 'Run of Shop' });
    expect(await within(report).findByTitle(reason)).toHaveTextContent('skipped');
    expect(within(report).getByTitle(/Live requests stay open/)).toHaveTextContent('1 skipped');
    expect(within(report).queryByRole('note')).not.toBeInTheDocument();
    expect(within(report).getByRole('button', { name: 'Re-run failed' })).toBeDisabled();
  });

  it('shows History with filters, restores a send and clears it after asking', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    let kept: RunnerHistoryEntry[] = [
      {
        at: new Date().toISOString(),
        environment: 'Staging',
        status: 402,
        totalMs: 1204,
        request: {
          method: 'POST',
          url: '{{baseUrl}}/v1/checkout',
          headers: [],
          body: { kind: 'json', text: '{"cartId":"crt_77"}' },
        },
      },
      {
        at: new Date().toISOString(),
        status: 200,
        totalMs: 11,
        request: { method: 'GET', url: '{{baseUrl}}/v1/products', headers: [] },
      },
    ];
    const { calls } = setup({
      'GET /runner/history': () => kept,
      'DELETE /runner/history': () => {
        kept = [];
        return { ok: true };
      },
      'POST /runner/code': () => ({ target: 'curl', label: 'cURL', code: 'curl checkout' }),
    });
    await userEvent.click(await screen.findByRole('radio', { name: 'History' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Show all' }));
    const view = screen.getByRole('region', { name: 'History' });
    expect(within(view).getByText('2 of 200 kept · newest first')).toBeInTheDocument();
    const card = within(view).getByRole('complementary', { name: 'Send' });
    expect(within(card).getByLabelText('Body')).toHaveTextContent('{"cartId":"crt_77"}');

    await userEvent.selectOptions(within(view).getByRole('combobox', { name: 'Status' }), 'ok');
    expect(within(view).queryByRole('button', { name: /v1\/checkout/ })).not.toBeInTheDocument();
    await userEvent.selectOptions(within(view).getByRole('combobox', { name: 'Status' }), 'any');
    await userEvent.type(
      within(view).getByRole('searchbox', { name: 'Search URL and body' }),
      'crt',
    );
    expect(within(view).queryByRole('button', { name: /v1\/products/ })).not.toBeInTheDocument();

    await userEvent.click(within(card).getByRole('button', { name: 'Copy as cURL' }));
    expect(await within(view).findByText('Copied as cURL.')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('curl checkout');

    await userEvent.click(within(view).getByRole('button', { name: 'Clear history…' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Clear history?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Clear history' }));
    await waitFor(() => {
      expect(calls('DELETE', '/runner/history')).toHaveLength(1);
    });
    expect(
      await within(view).findByText('Nothing sent yet. Each send adds a row here.'),
    ).toBeInTheDocument();
  });

  it('restores a send from History into the editor with its environment', async () => {
    setup({
      'GET /runner/history': () => [
        {
          at: new Date().toISOString(),
          environment: 'Staging',
          status: 402,
          request: { method: 'POST', url: '{{baseUrl}}/v1/checkout', headers: [] },
        },
      ],
    });
    await userEvent.click(await screen.findByRole('radio', { name: 'History' }));
    await screen.findByRole('button', { name: 'Show all' });
    fireEvent.keyDown(screen.getByRole('navigation', { name: 'Collections' }), {
      key: 'y',
      ctrlKey: true,
    });
    const view = await screen.findByRole('region', { name: 'History' });
    await userEvent.click(within(view).getByRole('button', { name: 'Restore into editor' }));
    expect(await screen.findByRole('textbox', { name: 'URL' })).toHaveValue(
      '{{baseUrl}}/v1/checkout',
    );
    expect(screen.queryByRole('region', { name: 'History' })).not.toBeInTheDocument();
    expect(
      within(await environmentList()).getByRole('button', {
        name: /Staging/,
      }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows a folder with its files, and moves, adds and deletes in it', async () => {
    const nested: RunnerTree = {
      collections: [
        {
          ...(tree.collections[0] ?? { path: 'Shop', name: 'Shop', requests: [] }),
          folders: [{ path: 'Shop/Cart', name: 'Cart', folders: [], requests: [] }],
        },
      ],
      problems: [],
    };
    const { calls } = setup({
      'GET /runner/requests': () => nested,
      'POST /runner/move': (request) => ({
        path: (json(request) as { to: string }).to,
        kind: 'request',
      }),
      'POST /runner/folders': (request) =>
        reply({ ...(json(request) as object), name: 'Orders', folders: [], requests: [] }, 201),
      'DELETE /runner/folders': () => ({ ok: true }),
    });
    const pane = screen.getByRole('navigation', { name: 'Collections' });
    await userEvent.click(await within(pane).findByRole('button', { name: /^Shop/ }));
    const view = screen.getByRole('region', { name: 'Folder Shop' });
    expect(within(view).getByText('List products.json')).toBeInTheDocument();
    expect(within(view).getByText('Cart/')).toBeInTheDocument();
    expect(within(view).getByText('not run')).toBeInTheDocument();
    expect(within(pane).getByRole('button', { name: /^Shop/ })).toHaveAttribute(
      'aria-current',
      'true',
    );

    await userEvent.selectOptions(
      within(view).getByRole('combobox', { name: 'Move List products to' }),
      'Shop/Cart',
    );
    await waitFor(() => {
      expect(calls('POST', '/runner/move')).toHaveLength(1);
    });
    expect(json(calls('POST', '/runner/move')[0] as HttpRequest)).toEqual({
      from: 'Shop/List products',
      to: 'Shop/Cart/List products',
    });
    expect(await within(view).findByText('Moved List products to Shop/Cart.')).toBeInTheDocument();

    await userEvent.click(within(view).getByRole('button', { name: 'New folder…' }));
    const dialog = await screen.findByRole('dialog', { name: 'New folder in Shop' });
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'cart');
    expect(within(dialog).getByText('cart is already here.')).toBeInTheDocument();
    await userEvent.clear(within(dialog).getByRole('textbox', { name: 'Name' }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Orders');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create folder' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'New folder in Shop' })).not.toBeInTheDocument();
    });
    expect(json(calls('POST', '/runner/folders')[0] as HttpRequest)).toEqual({
      path: 'Shop/Orders',
    });

    await userEvent.click(within(view).getByRole('button', { name: 'Delete…' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete Shop?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete collection' }));
    await waitFor(() => {
      expect(calls('DELETE', '/runner/folders')).toHaveLength(1);
    });
    expect((calls('DELETE', '/runner/folders')[0] as HttpRequest).path).toContain(
      'path=Shop&confirm=true',
    );
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Folder Shop' })).not.toBeInTheDocument();
    });
  });

  it('renames a folder and keeps its open tabs on their files', async () => {
    let current: RunnerTree = tree;
    const { calls } = setup({
      'GET /runner/requests': () => current,
      'POST /runner/move': () => {
        current = {
          collections: [
            {
              path: 'Store',
              name: 'Store',
              folders: [],
              requests: [
                {
                  path: 'Store/List products',
                  name: 'List products',
                  method: 'GET',
                  url: '{{baseUrl}}/v1/products',
                },
              ],
            },
          ],
          problems: [],
        };
        return { path: 'Store', kind: 'folder' };
      },
    });
    const pane = screen.getByRole('navigation', { name: 'Collections' });
    await userEvent.click(await within(pane).findByRole('button', { name: /List products/ }));
    await screen.findByRole('textbox', { name: 'URL' });
    await userEvent.click(within(pane).getByRole('button', { name: /^Shop/ }));
    const view = screen.getByRole('region', { name: 'Folder Shop' });
    await userEvent.click(within(view).getByRole('button', { name: 'Rename…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rename Shop' });
    await userEvent.clear(within(dialog).getByRole('textbox', { name: 'Name' }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Store');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Rename' }));
    expect(await screen.findByRole('region', { name: 'Folder Store' })).toBeInTheDocument();
    expect(json(calls('POST', '/runner/move')[0] as HttpRequest)).toEqual({
      from: 'Shop',
      to: 'Store',
    });
    await userEvent.click(
      within(screen.getByRole('region', { name: 'Folder Store' })).getByRole('button', {
        name: /^GET\s*List products/,
      }),
    );
    expect(within(pane).getByRole('button', { name: /List products/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(calls('GET', '/runner/request')).toHaveLength(1);
  });

  it('duplicates and reveals requests and folders from the folder view', async () => {
    const { api, calls } = setup({
      'POST /runner/duplicate': (request) => {
        const from = (json(request) as { from: string }).from;
        return reply({ path: `${from} copy`, kind: from === 'Shop' ? 'folder' : 'request' }, 201);
      },
    });
    const pane = screen.getByRole('navigation', { name: 'Collections' });
    await userEvent.click(await within(pane).findByRole('button', { name: /^Shop/ }));
    const view = screen.getByRole('region', { name: 'Folder Shop' });

    await userEvent.click(within(view).getByRole('button', { name: 'More for List products' }));
    const menu = await screen.findByRole('menu', { name: 'List products actions' });
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Duplicate' }));
    await waitFor(() => {
      expect(calls('POST', '/runner/duplicate')).toHaveLength(1);
    });
    expect(json(calls('POST', '/runner/duplicate')[0] as HttpRequest)).toEqual({
      from: 'Shop/List products',
    });
    expect(
      await within(view).findByText('Duplicated List products as List products copy.'),
    ).toBeInTheDocument();

    fireEvent.contextMenu(within(view).getByText('List products.json'));
    const again = await screen.findByRole('menu', { name: 'List products actions' });
    await userEvent.click(within(again).getByRole('menuitem', { name: 'Reveal file' }));
    expect(api.reveal).toHaveBeenCalledWith(BACKEND, { requestFile: 'Shop/List products' });

    await userEvent.click(within(view).getByRole('button', { name: 'Reveal folder' }));
    expect(api.reveal).toHaveBeenCalledWith(BACKEND, { requestFolder: 'Shop' });
    await userEvent.click(within(view).getByRole('button', { name: 'Duplicate' }));
    expect(await within(view).findByText('Duplicated Shop as Shop copy.')).toBeInTheDocument();
  });

  it('reorders a folder by keyboard and by dragging', async () => {
    const request = (name: string, method = 'GET') => ({
      path: `Shop/${name}`,
      name,
      method,
      url: '{{baseUrl}}/v1',
    });
    const ordered: RunnerTree = {
      collections: [
        {
          path: 'Shop',
          name: 'Shop',
          folders: [{ path: 'Shop/Cart', name: 'Cart', folders: [], requests: [] }],
          requests: [request('List'), request('Create', 'POST'), request('Remove', 'DELETE')],
        },
      ],
      problems: [],
    };
    const { calls } = setup({
      'GET /runner/requests': () => ordered,
      'PUT /runner/order': (sent) => ({
        folder: 'Shop',
        order: (json(sent) as { order: string[] }).order,
      }),
    });
    const pane = screen.getByRole('navigation', { name: 'Collections' });
    await userEvent.click(await within(pane).findByRole('button', { name: /^Shop/ }));
    const view = screen.getByRole('region', { name: 'Folder Shop' });

    fireEvent.keyDown(within(view).getByRole('button', { name: 'Reorder List' }), {
      key: 'ArrowDown',
      altKey: true,
    });
    await waitFor(() => {
      expect(calls('PUT', '/runner/order')).toHaveLength(1);
    });
    expect(json(calls('PUT', '/runner/order')[0] as HttpRequest)).toEqual({
      folder: 'Shop',
      order: ['Cart', 'Create', 'List', 'Remove'],
    });
    expect(await within(view).findByText('Moved List to place 2 of 3.')).toBeInTheDocument();

    const handle = within(view).getByRole('button', { name: 'Reorder Remove' });
    const target = within(view).getByText('List.json').closest('tr') as HTMLElement;
    fireEvent.dragStart(handle, { dataTransfer: { setData: vi.fn(), effectAllowed: '' } });
    fireEvent.dragOver(target, { clientY: -1, dataTransfer: { dropEffect: '' } });
    expect(target).toHaveClass('runner-drop-before');
    fireEvent.drop(target, { clientY: -1, dataTransfer: {} });
    await waitFor(() => {
      expect(calls('PUT', '/runner/order')).toHaveLength(2);
    });
    expect(json(calls('PUT', '/runner/order')[1] as HttpRequest)).toEqual({
      folder: 'Shop',
      order: ['Cart', 'Remove', 'List', 'Create'],
    });
  });

  it('keeps folder variables and auth, and a saved request in it uses them', async () => {
    let stored: RunnerFolderSettings = { path: 'Shop', variables: [] };
    const { calls } = setup({
      'GET /runner/request': () => ({
        ...saved,
        request: { ...saved.request, url: '{{baseUrl}}/v1/carts/{{cartId}}' },
      }),
      'GET /runner/folder-settings': (request) =>
        request.path.includes('inherited=true')
          ? {
              variables: Object.fromEntries(
                stored.variables.map((item) => [item.name, item.value]),
              ),
              ...(stored.auth === undefined ? {} : { auth: stored.auth, authFrom: 'Shop' }),
            }
          : stored,
      'PUT /runner/folder-settings': (request) => {
        stored = json(request) as RunnerFolderSettings;
        return stored;
      },
    });
    const pane = screen.getByRole('navigation', { name: 'Collections' });
    await userEvent.click(await within(pane).findByRole('button', { name: /^Shop/ }));
    const form = await screen.findByRole('form', { name: 'Folder settings' });
    await userEvent.click(within(form).getByRole('button', { name: 'Add variable' }));
    await userEvent.type(
      within(form).getByRole('textbox', { name: 'Variable 1 name' }),
      'bad name',
    );
    expect(within(form).getByText(/is not a variable name/)).toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Save folder settings' })).toBeDisabled();
    await userEvent.clear(within(form).getByRole('textbox', { name: 'Variable 1 name' }));
    await userEvent.type(within(form).getByRole('textbox', { name: 'Variable 1 name' }), 'cartId');
    await userEvent.type(within(form).getByRole('textbox', { name: 'Variable 1 value' }), 'crt_77');
    await userEvent.selectOptions(within(form).getByRole('combobox', { name: 'Type' }), 'bearer');
    fireEvent.change(within(form).getByRole('textbox', { name: 'Token' }), {
      target: { value: '{{token}}' },
    });
    await userEvent.click(within(form).getByRole('button', { name: 'Save folder settings' }));
    expect(await within(form).findByText('Saved.')).toBeInTheDocument();
    expect(json(calls('PUT', '/runner/folder-settings')[0] as HttpRequest)).toEqual({
      path: 'Shop',
      variables: [{ name: 'cartId', value: 'crt_77' }],
      auth: { kind: 'bearer', token: '{{token}}' },
    });

    await userEvent.click(within(pane).getByRole('button', { name: /List products/ }));
    const chips = await screen.findByRole('list', { name: 'Variables in the URL' });
    expect(await within(chips).findByText('cartId → crt_77')).toBeInTheDocument();
    await userEvent.click(
      within(screen.getByRole('tablist', { name: 'Request parts' })).getByRole('tab', {
        name: /^Authorization/,
      }),
    );
    expect(
      await screen.findByText(/this request uses Shop's: Bearer token from \{\{token\}\}\./),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');
    expect(json(calls('POST', '/runner/send')[0] as HttpRequest)).toMatchObject({
      path: 'Shop/List products',
      environment: 'Local',
    });
  });

  it('keeps folder headers, and a saved request in it shows the ones it gets', async () => {
    let stored: RunnerFolderSettings = { path: 'Shop', variables: [] };
    const { calls } = setup({
      'GET /runner/request': () => ({
        ...saved,
        request: { ...saved.request, headers: [{ name: 'accept', value: 'text/plain' }] },
      }),
      'GET /runner/folder-settings': (request) =>
        request.path.includes('inherited=true')
          ? {
              variables: {},
              ...(stored.headers === undefined
                ? {}
                : { headers: stored.headers.map((header) => ({ ...header, from: 'Shop' })) }),
            }
          : stored,
      'PUT /runner/folder-settings': (request) => {
        stored = json(request) as RunnerFolderSettings;
        return stored;
      },
    });
    const pane = screen.getByRole('navigation', { name: 'Collections' });
    await userEvent.click(await within(pane).findByRole('button', { name: /^Shop/ }));
    const form = await screen.findByRole('form', { name: 'Folder settings' });
    await userEvent.click(within(form).getByRole('button', { name: 'Add header' }));
    await userEvent.type(within(form).getByRole('textbox', { name: 'Header 1 name' }), 'Accept');
    fireEvent.change(within(form).getByRole('textbox', { name: 'Header 1 value' }), {
      target: { value: 'application/json' },
    });
    await userEvent.click(within(form).getByRole('button', { name: 'Add header' }));
    await userEvent.type(within(form).getByRole('textbox', { name: 'Header 2 name' }), 'accept');
    expect(within(form).getByText('The header accept is listed twice.')).toBeInTheDocument();
    await userEvent.clear(within(form).getByRole('textbox', { name: 'Header 2 name' }));
    await userEvent.type(within(form).getByRole('textbox', { name: 'Header 2 name' }), 'X-Tenant');
    fireEvent.change(within(form).getByRole('textbox', { name: 'Header 2 value' }), {
      target: { value: '{{tenant}}' },
    });
    await userEvent.click(within(form).getByRole('button', { name: 'Save folder settings' }));
    expect(await within(form).findByText('Saved.')).toBeInTheDocument();
    expect(json(calls('PUT', '/runner/folder-settings')[0] as HttpRequest)).toEqual({
      path: 'Shop',
      variables: [],
      headers: [
        { name: 'Accept', value: 'application/json' },
        { name: 'X-Tenant', value: '{{tenant}}' },
      ],
    });

    await userEvent.click(within(pane).getByRole('button', { name: /List products/ }));
    await userEvent.click(
      within(await screen.findByRole('tablist', { name: 'Request parts' })).getByRole('tab', {
        name: /^Headers/,
      }),
    );
    const note = await screen.findByRole('note');
    expect(note).toHaveTextContent('X-Tenant: {{tenant}} from Shop');
    expect(note).toHaveTextContent(
      'Accept: application/json from Shop, replaced by this request’s own',
    );
  });

  it('shows a viewer a folder without changing it', async () => {
    setup(
      {
        'GET /runner/folder-settings': () => ({
          path: 'Shop',
          variables: [{ name: 'currency', value: 'EGP' }],
          auth: { kind: 'apikey', name: 'X-Key', place: 'header', value: '{{key}}' },
        }),
      },
      'viewer',
    );
    const pane = screen.getByRole('navigation', { name: 'Collections' });
    await userEvent.click(await within(pane).findByRole('button', { name: /^Shop/ }));
    const view = screen.getByRole('region', { name: 'Folder Shop' });
    expect(within(view).queryByRole('button', { name: 'Rename…' })).not.toBeInTheDocument();
    expect(within(view).queryByRole('combobox', { name: /Move/ })).not.toBeInTheDocument();
    expect(within(view).queryByRole('button', { name: 'Duplicate' })).not.toBeInTheDocument();
    expect(within(view).queryByRole('button', { name: /^Reorder/ })).not.toBeInTheDocument();
    expect(await within(view).findByText('EGP')).toBeInTheDocument();
    expect(within(view).getByText('API key X-Key in the headers.')).toBeInTheDocument();
    expect(within(view).queryByRole('form', { name: 'Folder settings' })).not.toBeInTheDocument();
    expect(within(view).getByRole('button', { name: /^GET\s*List products/ })).toBeInTheDocument();
  });

  it('offers no run to a viewer', async () => {
    setup({}, 'viewer');
    await screen.findByRole('button', { name: /List products/ });
    expect(screen.queryByRole('button', { name: 'Run Shop' })).not.toBeInTheDocument();
  });

  it('saves a new request as a file in a collection', async () => {
    const { calls } = setup({
      'PUT /runner/request': (request) => ({
        path: 'Shop/Search',
        name: 'Search',
        ...(json(request) as object),
      }),
    });
    await newRequest();
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), {
      target: { value: '{{baseUrl}}/search' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save request' });
    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'Search');
    expect(
      within(dialog).getByText('Saved as requests/Shop/Search.json in this backend’s folder.'),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const put = calls('PUT', '/runner/request')[0] as HttpRequest;
    expect(put.path).toBe('/runner/request?path=Shop%2FSearch');
    expect(json(put)).toEqual({
      request: { method: 'GET', url: '{{baseUrl}}/search', headers: [] },
    });
    expect(screen.getByRole('tab', { name: /Search/ })).toBeInTheDocument();
  });

  it('refuses a name that is already saved', async () => {
    setup();
    await newRequest();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save request' });
    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'list products');
    expect(within(dialog).getByRole('status')).toHaveTextContent('is already saved');
  });

  it('asks before closing a tab with unsaved edits', async () => {
    setup();
    await newRequest();
    await userEvent.click(screen.getByRole('button', { name: /^Close/ }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Close without saving?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Close' }));
    expect(await screen.findByRole('heading', { name: 'No request open' })).toBeInTheDocument();
  });

  it('lets a viewer read requests but not send or save them', async () => {
    setup({}, 'viewer');
    expect(screen.queryByRole('button', { name: 'New request' })).not.toBeInTheDocument();
    const pane = screen.getByRole('navigation', { name: 'Collections' });
    await userEvent.click(await within(pane).findByRole('button', { name: /List products/ }));
    expect(await screen.findByRole('button', { name: 'Send' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});

describe('Request bodies', () => {
  const openBody = async () => {
    await newRequest();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Method' }), 'POST');
    await userEvent.click(
      within(screen.getByRole('tablist', { name: 'Request parts' })).getByRole('tab', {
        name: /^Body/,
      }),
    );
  };

  it('edits a URL-encoded body as rows with an encoded preview, and sends it with its Content-Type', async () => {
    const { calls } = setup();
    await openBody();
    await userEvent.click(screen.getByRole('radio', { name: 'URL-encoded' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add field' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Field 1' }), { target: { value: 'q' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Value 1' }), {
      target: { value: 'red shoes' },
    });
    expect(
      within(screen.getByRole('complementary', { name: 'Encoded preview' })).getByText(
        'q=red+shoes',
      ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');
    const sent = json(calls('POST', '/runner/send')[0] as HttpRequest) as { request: unknown };
    expect(sent.request).toEqual({
      method: 'POST',
      url: '{{baseUrl}}/',
      headers: [{ name: 'Content-Type', value: 'application/x-www-form-urlencoded' }],
      body: { kind: 'text', text: 'q=red+shoes' },
    });
    expect(
      within(screen.getByRole('tablist', { name: 'Request parts' })).getByRole('tab', {
        name: /^Body/,
      }),
    ).toHaveTextContent('URL-encoded');
  });

  it('points at a mistake in a JSON body, and accepts bare variables', async () => {
    setup();
    await openBody();
    await userEvent.click(screen.getByRole('radio', { name: 'JSON' }));
    const editor = screen.getByRole('textbox', { name: 'JSON body' });
    fireEvent.change(editor, { target: { value: '{\n  "a": 1\n  "b": 2\n}' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('line 3, column 3.');
    fireEvent.change(editor, { target: { value: '{"coupon": {{coupon}}}' } });
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
    expect(screen.getByText(/Valid JSON\./)).toBeInTheDocument();
  });

  it('shows the fields the endpoint takes and what the body misses', async () => {
    const { calls } = setup({
      'POST /runner/body-schema': (request) =>
        (json(request) as { request: { url: string } }).request.url.endsWith('/todos')
          ? {
              endpoint: 'POST /api/todos',
              required: true,
              schema: {
                type: 'object',
                additionalProperties: false,
                required: ['title'],
                properties: { title: { type: 'string' }, done: { type: 'boolean' } },
              },
            }
          : {},
    });
    await openBody();
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), {
      target: { value: '{{baseUrl}}/api/todos' },
    });
    await userEvent.click(screen.getByRole('radio', { name: 'JSON' }));
    const hint = await screen.findByRole('region', { name: 'What this endpoint takes' });
    expect(hint).toHaveTextContent('Body for POST /api/todos, which needs one.');
    expect(hint).toHaveTextContent('title string required');
    expect(hint).toHaveTextContent('done boolean');
    const last = calls('POST', '/runner/body-schema').at(-1);
    expect(json(last as HttpRequest)).toEqual({
      request: { method: 'POST', url: '{{baseUrl}}/api/todos', headers: [] },
      environment: 'Local',
    });
    await userEvent.click(within(hint).getByRole('button', { name: 'Start with these fields' }));
    expect(screen.getByRole('textbox', { name: 'JSON body' })).toHaveValue(
      '{\n  "title": "",\n  "done": false\n}',
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'JSON body' }), {
      target: { value: '{"done": {{done}}, "colour": "red"}' },
    });
    expect(await within(hint).findByText('Missing a required field: title.')).toBeInTheDocument();
    expect(within(hint).getByText(/doesn’t take colour/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), {
      target: { value: 'https://example.com/other' },
    });
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'What this endpoint takes' })).toBeNull();
    });
  });

  it('sets the Content-Type of a raw body', async () => {
    setup();
    await openBody();
    await userEvent.click(screen.getByRole('radio', { name: 'Raw' }));
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Content type' }),
      'application/xml',
    );
    await userEvent.click(
      within(screen.getByRole('tablist', { name: 'Request parts' })).getByRole('tab', {
        name: /^Headers/,
      }),
    );
    expect(screen.getByRole('textbox', { name: 'Name 1' })).toHaveValue('Content-Type');
    expect(screen.getByRole('textbox', { name: 'Value 1' })).toHaveValue('application/xml');
  });

  it('sends a file as a binary body', async () => {
    const { calls } = setup();
    await openBody();
    await userEvent.click(screen.getByRole('radio', { name: 'Binary' }));
    expect(
      screen.getByText('Write the path of the file to send. Send stops until it has one.'),
    ).toBeInTheDocument();
    await userEvent.type(
      screen.getByRole('textbox', { name: 'File to send' }),
      'fixtures/lamp.png',
    );
    expect(screen.getByText(/read from the file’s bytes/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');
    const sent = json(calls('POST', '/runner/send')[0] as HttpRequest) as {
      request: RunnerRequest;
    };
    expect(sent.request.body).toEqual({ kind: 'file', file: 'fixtures/lamp.png' });
  });

  it('loads a GraphQL schema from the request’s URL and lists its operations', async () => {
    const { calls } = setup({
      'POST /runner/graphql-schema': () => ({
        sdl: 'type Query {\n  cart(id: ID!): Cart\n}',
        queryType: 'Query',
        operations: { query: ['cart'], mutation: ['placeOrder'], subscription: [] },
        typeCount: 62,
      }),
    });
    await openBody();
    await userEvent.click(screen.getByRole('radio', { name: 'GraphQL' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Variables (JSON)' }), {
      target: { value: '[1]' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Variables must be a JSON object');
    const schema = screen.getByRole('complementary', { name: 'Schema' });
    await userEvent.click(within(schema).getByRole('button', { name: 'Load schema' }));
    expect(await within(schema).findByText('62 types')).toBeInTheDocument();
    expect(
      within(within(schema).getByRole('list', { name: 'Operations' })).getByText('placeOrder'),
    ).toBeInTheDocument();
    expect(json(calls('POST', '/runner/graphql-schema')[0] as HttpRequest)).toMatchObject({
      request: { url: '{{baseUrl}}/' },
      environment: 'Local',
    });
  });

  it('suggests fields from the loaded schema with Ctrl+Space and puts the chosen one in the query', async () => {
    setup({
      'POST /runner/graphql-schema': () => ({
        sdl: 'type Query {\n  cart(id: ID!): Cart\n  me: User\n}\n\ntype Cart {\n  id: ID!\n  itemCount: Int!\n}\n\ntype User {\n  name: String\n}',
        queryType: 'Query',
        operations: { query: ['cart', 'me'], mutation: [], subscription: [] },
        typeCount: 5,
      }),
    });
    await openBody();
    await userEvent.click(screen.getByRole('radio', { name: 'GraphQL' }));
    const schema = screen.getByRole('complementary', { name: 'Schema' });
    await userEvent.click(within(schema).getByRole('button', { name: 'Load schema' }));
    expect(await screen.findByText(/Ctrl\+Space suggests fields/)).toBeInTheDocument();
    const query = screen.getByRole('textbox', { name: 'Query' });
    fireEvent.change(query, { target: { value: '{ cart(id: "1") { i } }' } });
    (query as HTMLTextAreaElement).setSelectionRange(19, 19);
    fireEvent.keyDown(query, { key: ' ', code: 'Space', ctrlKey: true });
    const list = screen.getByRole('listbox', { name: 'Schema suggestions' });
    expect(
      within(list)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['id: ID!', 'itemCount: Int!']);
    fireEvent.keyDown(query, { key: 'ArrowDown' });
    expect(within(list).getByRole('option', { selected: true })).toHaveTextContent('itemCount');
    fireEvent.keyDown(query, { key: 'Enter' });
    expect(query).toHaveValue('{ cart(id: "1") { itemCount } }');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.change(query, { target: { value: '{ m }' } });
    (query as HTMLTextAreaElement).setSelectionRange(3, 3);
    fireEvent.keyDown(query, { key: ' ', code: 'Space', ctrlKey: true });
    expect(
      within(screen.getByRole('listbox', { name: 'Schema suggestions' })).getByRole('option'),
    ).toHaveTextContent('me');
    fireEvent.keyDown(query, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(query).toHaveValue('{ m }');
  });
});

describe('Authorization and headers', () => {
  const openPart = async (name: RegExp) => {
    await userEvent.click(
      within(screen.getByRole('tablist', { name: 'Request parts' })).getByRole('tab', { name }),
    );
  };

  it('signs in with a Bearer token, shown masked, and sends it as a header', async () => {
    const { calls } = setup();
    await newRequest();
    await openPart(/^Authorization/);
    await userEvent.click(screen.getByRole('radio', { name: 'Bearer' }));
    const token = screen.getByLabelText('Token');
    expect(token).toHaveAttribute('type', 'password');
    fireEvent.change(token, { target: { value: 'eyJhbGciOi' } });
    const wire = screen.getByRole('complementary', { name: 'On the wire' });
    expect(within(wire).getByText('Authorization: Bearer eyJh••••')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show secrets' }));
    expect(within(wire).getByText('Authorization: Bearer eyJhbGciOi')).toBeInTheDocument();
    expect(
      within(screen.getByRole('tablist', { name: 'Request parts' })).getByRole('tab', {
        name: /^Authorization/,
      }),
    ).toHaveTextContent('Bearer');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');
    const sent = json(calls('POST', '/runner/send')[0] as HttpRequest) as {
      request: { headers: unknown };
    };
    expect(sent.request.headers).toEqual([{ name: 'Authorization', value: 'Bearer eyJhbGciOi' }]);
  });

  it('acts as an app user, with a token the engine issues on each send', async () => {
    const { calls } = setup();
    await newRequest();
    await openPart(/^Authorization/);
    await userEvent.click(screen.getByRole('radio', { name: 'Act as app user' }));
    expect(
      screen.getByText('Write the user name or email of the app user to act as.'),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('App user'), { target: { value: 'mona' } });
    const wire = screen.getByRole('complementary', { name: 'On the wire' });
    expect(
      within(wire).getByText('Authorization: Bearer (a new token for mona, each send)'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');
    const sent = json(calls('POST', '/runner/send')[0] as HttpRequest) as {
      request: { headers: unknown };
    };
    expect(sent.request.headers).toEqual([
      { name: 'Authorization', value: 'Bearer {{$appUser:mona}}' },
    ]);
  });

  it('signs in with OAuth2 against the backend and sends Bearer {{token}}', async () => {
    const { calls } = setup({
      'GET /oauth': () => ({
        enabled: true,
        provider: 'google',
        clients: [{ clientId: 'web', name: 'Web app', redirectUris: ['myapp://cb'] }],
        endpoints: {},
      }),
      'POST /runner/oauth2-token': () => ({
        saved: 'saved',
        expiresIn: 1800,
        scope: 'openid profile email',
        idTokenClaims: { aud: 'web', sub: '1' },
      }),
    });
    await newRequest();
    await openPart(/^Authorization/);
    await userEvent.click(screen.getByRole('radio', { name: 'OAuth2' }));
    const wire = screen.getByRole('complementary', { name: 'On the wire' });
    expect(within(wire).getByText('Authorization: Bearer {{token}}')).toBeInTheDocument();
    expect(await screen.findByRole('combobox', { name: 'Client' })).toHaveValue('web');
    const get = screen.getByRole('button', { name: 'Get new token' });
    expect(get).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Sign in as'), { target: { value: 'emilys' } });
    await userEvent.click(get);
    expect(
      await screen.findByText('Signed in as emilys. The token works for 30 minutes.'),
    ).toBeInTheDocument();
    expect(json(calls('POST', '/runner/oauth2-token')[0] as HttpRequest)).toEqual({
      client: 'web',
      user: 'emilys',
      scope: 'openid profile email',
    });
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');
    const sent = json(calls('POST', '/runner/send')[0] as HttpRequest) as {
      request: { headers: unknown };
    };
    expect(sent.request.headers).toEqual([{ name: 'Authorization', value: 'Bearer {{token}}' }]);
  });

  it('moves an API key from a header to the query string', async () => {
    setup();
    await newRequest();
    await openPart(/^Authorization/);
    await userEvent.click(screen.getByRole('radio', { name: 'API key' }));
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'k1' } });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Add to' }), 'query');
    expect(screen.getByRole('textbox', { name: 'URL' })).toHaveValue('{{baseUrl}}/?X-API-Key=k1');
    await openPart(/^Headers/);
    expect(screen.getByText('0 headers')).toBeInTheDocument();
  });

  it('reads Basic sign-in back from a request that has the header', async () => {
    setup();
    await newRequest();
    await openPart(/^Headers/);
    await userEvent.click(screen.getByRole('button', { name: 'Add header' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name 1' }), {
      target: { value: 'Authorization' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Value 1' }), {
      target: { value: 'Basic YWRhOnNlY3JldA==' },
    });
    await openPart(/^Authorization/);
    expect(screen.getByRole('radio', { name: 'Basic' })).toBeChecked();
    expect(screen.getByLabelText('Username')).toHaveValue('ada');
    expect(screen.getByLabelText('Password')).toHaveValue('secret');
  });

  it('warns about a header sent twice, adds a preset and lists what the engine adds', async () => {
    setup();
    await newRequest();
    await openPart(/^Headers/);
    const presets = screen.getByRole('complementary', { name: 'Header presets' });
    await userEvent.click(within(presets).getByRole('button', { name: /JSON API/ }));
    expect(screen.getByRole('textbox', { name: 'Name 1' })).toHaveValue('Accept');
    expect(screen.getByRole('textbox', { name: 'Name 2' })).toHaveValue('Content-Type');
    await userEvent.click(screen.getByRole('button', { name: 'Add header' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name 3' }), {
      target: { value: 'accept' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Value 3' }), {
      target: { value: '*/*' },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Accept is sent more than once');
    expect(screen.getByText('3 headers · 1 duplicate')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sort A to Z' }));
    expect(screen.getByRole('textbox', { name: 'Name 3' })).toHaveValue('Content-Type');
    expect(within(presets).getByText('Host: from the URL')).toBeInTheDocument();
  });
});

describe('Response views', () => {
  const orderResponse: RunnerResponse = {
    ...okResponse,
    url: 'http://127.0.0.1:8556/v1/checkout',
    body: '{"order":{"id":"ord_4471","orderId":"4471","total":{"amount":510}}}',
  };
  const sendIt = async () => {
    await newRequest();
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');
  };

  it('shows the cookies a response set and the jar, and removes them', async () => {
    let cookies = [
      {
        name: 'sid',
        value: 's1',
        domain: 'shop.test',
        hostOnly: true,
        path: '/',
        secure: false,
        httpOnly: true,
      },
      {
        name: 'theme',
        value: 'dark',
        domain: 'shop.test',
        hostOnly: false,
        path: '/',
        expires: '2031-01-01T00:00:00.000Z',
        secure: true,
        httpOnly: false,
      },
    ];
    const { calls } = setup({
      'POST /runner/send': () => ({
        ...orderResponse,
        headers: [
          ...orderResponse.headers,
          { name: 'Set-Cookie', value: 'sid=s1; Path=/; HttpOnly' },
        ],
      }),
      'GET /runner/cookies': () => ({ cookies }),
      'DELETE /runner/cookies': (request) => {
        const query = new URLSearchParams(request.path.split('?')[1] ?? '');
        const name = query.get('name');
        const before = cookies.length;
        cookies = name === null ? [] : cookies.filter((cookie) => cookie.name !== name);
        return { removed: before - cookies.length };
      },
    });
    await sendIt();
    await userEvent.click(screen.getByRole('tab', { name: /Cookies/ }));
    const set = screen.getByRole('table', { name: 'Cookies set by this response' });
    expect(within(set).getByText('Path=/; HttpOnly')).toBeInTheDocument();
    const jar = await screen.findByRole('table', { name: 'Cookie jar' });
    expect(
      within(jar).getByText('shop.test and its subdomains · HTTPS only', { exact: false }),
    ).toBeInTheDocument();
    expect(within(jar).getByText('When the jar is cleared')).toBeInTheDocument();
    await userEvent.click(within(jar).getByRole('button', { name: 'Remove sid for shop.test/' }));
    expect(calls('DELETE', '/runner/cookies')[0]?.path).toBe(
      '/runner/cookies?domain=shop.test&path=%2F&name=sid',
    );
    await waitFor(() => {
      expect(within(jar).queryByText('s1')).not.toBeInTheDocument();
    });
    await userEvent.click(screen.getByRole('button', { name: 'Clear jar' }));
    expect(await screen.findByText('Empty')).toBeInTheDocument();
    expect(calls('DELETE', '/runner/cookies')[1]?.path).toBe('/runner/cookies');
  });

  it('AC-M23: UX-15 the Response below switch shows before the first send and after a failed one', async () => {
    setup({ 'POST /runner/send': () => reply({ detail: 'connect ECONNREFUSED 127.0.0.1:9' }, 502) });
    await newRequest();
    const toggle = () => within(screen.getByRole('region', { name: 'Response' })).getByRole('button', { name: 'Response below' });
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle());
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('ECONNREFUSED');
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
  });

  it('puts the response below the request and back, and keeps the choice', async () => {
    setup({ 'POST /runner/send': () => orderResponse });
    await sendIt();
    const separator = screen.getByRole('separator', { name: 'Request and response' });
    expect(separator).toHaveAttribute('aria-orientation', 'vertical');
    // UX-15: the layout switch is a view control of the response, not a URL bar button.
    const toggle = within(screen.getByRole('region', { name: 'Response' })).getByRole('button', { name: 'Response below' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(separator).toHaveAttribute('aria-orientation', 'horizontal');
    expect(window.localStorage.getItem('mockyard.requests.layout.v1')).toBe('below');
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'URL' }), {
      key: '¬',
      code: 'KeyL',
      altKey: true,
      ctrlKey: true,
    });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(window.localStorage.getItem('mockyard.requests.layout.v1')).toBe('beside');
  });

  it('searches the body and counts the matches', async () => {
    setup({ 'POST /runner/send': () => orderResponse });
    await sendIt();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search the body' }), {
      target: { value: 'orderid' },
    });
    expect(screen.getByText('1 of 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Response body').querySelector('mark.current')).toHaveTextContent(
      'orderId',
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Raw' }));
    expect(screen.getByLabelText('Response body')).toHaveTextContent(orderResponse.body);
  });

  it('filters a JSON body with a JSONPath and says why a path cannot be read', async () => {
    setup({ 'POST /runner/send': () => orderResponse });
    await sendIt();
    const filter = screen.getByRole('searchbox', { name: 'Filter with a JSONPath' });
    fireEvent.change(filter, { target: { value: '$..amount' } });
    expect(screen.getByRole('status')).toHaveTextContent('1 match, shown as a list.');
    expect(screen.getByLabelText('Response body').textContent).toBe('[\n  510\n]');
    fireEvent.change(filter, { target: { value: '$.order[' } });
    expect(screen.getByRole('status')).toHaveTextContent('a [ is not closed');
    expect(screen.getByLabelText('Response body')).toHaveTextContent('ord_4471');
    fireEvent.change(filter, { target: { value: '' } });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Raw' }));
    expect(
      screen.queryByRole('searchbox', { name: 'Filter with a JSONPath' }),
    ).not.toBeInTheDocument();
  });

  it('shows a tree that folds, and copies the path of a value', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    setup({ 'POST /runner/send': () => orderResponse });
    await sendIt();
    await userEvent.click(screen.getByRole('radio', { name: 'Tree' }));
    const tree = screen.getByRole('list', { name: 'Response tree' });
    await userEvent.click(within(tree).getByRole('button', { name: '510' }));
    expect(writeText).toHaveBeenCalledWith('order.total.amount');
    expect(await screen.findByText('Copied order.total.amount')).toBeInTheDocument();
    await userEvent.click(within(tree).getByRole('button', { name: 'Fold order' }));
    expect(within(tree).queryByRole('button', { name: '"ord_4471"' })).not.toBeInTheDocument();
  });

  it('saves the response as a mock scenario, replacing one after asking', async () => {
    let attempts = 0;
    const { calls } = setup({
      'POST /runner/send': () => orderResponse,
      'POST /runner/save-scenario': () => {
        attempts += 1;
        return attempts === 1
          ? reply({ title: 'Conflict', detail: 'It already has a scenario.' }, 409)
          : {
              endpointId: 'checkout',
              name: 'checkout-200',
              created: false,
              scenario: { status: 200 },
              droppedHeaders: ['content-type'],
            };
      },
    });
    await sendIt();
    await userEvent.click(screen.getByRole('button', { name: 'Save as mock' }));
    const dialog = screen.getByRole('dialog', { name: 'Save as mock' });
    expect(within(dialog).getByRole('textbox', { name: 'Scenario name' })).toHaveValue(
      'checkout-200',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'already has a scenario named',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Replace' }));
    expect(await screen.findByText(/Left out: content-type/)).toBeInTheDocument();
    const bodies = calls('POST', '/runner/save-scenario').map((request) => json(request));
    expect(bodies[0]).toMatchObject({
      method: 'GET',
      url: 'http://127.0.0.1:8556/v1/checkout',
      name: 'checkout-200',
      response: { status: 200, encoding: 'utf8', body: orderResponse.body },
    });
    expect(bodies[0]).not.toHaveProperty('replace');
    expect(bodies[1]).toMatchObject({ replace: true });
  });

  it('saves the response as an example of a saved request, opens it and deletes it', async () => {
    const example = {
      name: '200 OK',
      status: 200,
      statusText: 'OK',
      headers: [{ name: 'Content-Type', value: 'application/json' }],
      body: orderResponse.body,
      savedAt: '2026-12-13T10:00:00.000Z',
    };
    const withExample: SavedRequest = { ...saved, examples: [example] };
    const { calls } = setup({
      'POST /runner/send': () => orderResponse,
      'PUT /runner/example': () => ({ saved: withExample, leftOut: ['set-cookie'] }),
      'DELETE /runner/example': () => saved,
    });
    const pane = screen.getByRole('navigation', { name: 'Collections' });
    await userEvent.click(await within(pane).findByRole('button', { name: /List products/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');
    expect(screen.queryByRole('combobox', { name: 'Open an example' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save as example' }));
    const dialog = screen.getByRole('dialog', { name: 'Save as example' });
    expect(within(dialog).getByRole('textbox', { name: 'Example name' })).toHaveValue('200 OK');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Left out: set-cookie/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    const [put] = calls('PUT', '/runner/example');
    expect(put?.path).toBe('/runner/example?path=Shop%2FList%20products');
    expect(json(put as HttpRequest)).toMatchObject({
      name: '200 OK',
      status: 200,
      body: orderResponse.body,
    });

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Open an example' }),
      '200 OK',
    );
    const view = screen.getByRole('region', { name: 'Example' });
    expect(within(view).getByText('Example “200 OK”')).toBeInTheDocument();
    expect(within(view).getByRole('table', { name: 'Example headers' })).toHaveTextContent(
      'application/json',
    );
    await userEvent.click(within(view).getByRole('button', { name: 'Delete example' }));
    await userEvent.click(
      within(screen.getByRole('dialog', { name: /Delete the example/ })).getByRole('button', {
        name: 'Delete',
      }),
    );
    expect(await screen.findByRole('region', { name: 'Response' })).toBeInTheDocument();
    expect(calls('DELETE', '/runner/example')[0]?.path).toContain('name=200%20OK');
    expect(screen.queryByRole('combobox', { name: 'Open an example' })).not.toBeInTheDocument();
  });
});

describe('Tests', () => {
  const orderResponse: RunnerResponse = {
    ...okResponse,
    body: '{"order":{"id":"ord_4471","orderId":"4471"}}',
  };
  const part = (name: RegExp) =>
    within(screen.getByRole('tablist', { name: 'Request parts' })).getByRole('tab', { name });

  it('runs the checks after a send and shows each result and the variables', async () => {
    const { calls } = setup({
      'POST /runner/send': () => orderResponse,
      'POST /runner/checks': () => ({
        passed: false,
        results: [
          { check: { source: 'status', op: 'equals', value: '200' }, passed: true, actual: '200' },
          {
            check: { source: 'json', path: 'order.id', op: 'equals', value: 'ord_1' },
            passed: false,
            actual: 'ord_4471',
            message: 'Expected ord_1.',
          },
        ],
        variables: { orderId: '4471' },
        missing: [],
      }),
    });
    await newRequest();
    await userEvent.click(part(/^Tests/));
    await userEvent.click(screen.getByRole('button', { name: 'Add check' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add check' }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Check 2 reads' }), 'json');
    fireEvent.change(screen.getByRole('textbox', { name: 'Check 2 JSON path' }), {
      target: { value: 'order.id' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Check 2 value' }), {
      target: { value: 'ord_1' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Add check' }));
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Check 3 reads' }),
      'header',
    );
    expect(screen.getByText('Name the header.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add variable' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Variable 1 name' }), {
      target: { value: 'orderId' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Variable 1 JSON path' }), {
      target: { value: 'order.orderId' },
    });
    expect(part(/^Tests/)).toHaveTextContent('4');

    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    const views = screen.getByRole('tablist', { name: 'Response views' });
    await waitFor(() => {
      expect(within(views).getByRole('tab', { name: /^Tests/ })).toHaveTextContent('1/2');
    });
    await userEvent.click(within(views).getByRole('tab', { name: /^Tests/ }));
    expect(screen.getByText('1 of 2 checks failed.')).toBeInTheDocument();
    expect(json(calls('POST', '/runner/checks')[0] as HttpRequest)).toEqual({
      response: {
        status: 200,
        headers: orderResponse.headers,
        encoding: 'utf8',
        body: orderResponse.body,
        timing: { totalMs: orderResponse.timing.totalMs },
      },
      checks: [
        { source: 'status', op: 'equals', value: '200' },
        { source: 'json', path: 'order.id', op: 'equals', value: 'ord_1' },
      ],
      extract: [{ variable: 'orderId', source: 'json', path: 'order.orderId' }],
    });
    const results = screen.getByRole('list', { name: 'Check results' });
    expect(results).toHaveTextContent('Failed JSON value order.id equals ord_1');
    expect(results).toHaveTextContent('Got ord_4471.');
    expect(screen.getByRole('table', { name: 'Variables copied' })).toHaveTextContent('4471');
  });

  it('runs the checks again on the last response without sending', async () => {
    const { calls } = setup({
      'POST /runner/send': () => orderResponse,
      'POST /runner/checks': () => ({ passed: true, results: [], variables: {}, missing: [] }),
    });
    await newRequest();
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');
    expect(calls('POST', '/runner/checks')).toHaveLength(0);
    await userEvent.click(part(/^Tests/));
    await userEvent.click(screen.getByRole('button', { name: 'Add check' }));
    await userEvent.click(screen.getByRole('button', { name: 'Run checks again' }));
    await waitFor(() => {
      expect(calls('POST', '/runner/checks')).toHaveLength(1);
    });
    expect(calls('POST', '/runner/send')).toHaveLength(1);
  });

  it('puts the copied variables into the active environment', async () => {
    const { calls } = setup({
      'POST /runner/send': () => orderResponse,
      'POST /runner/checks': () => ({
        passed: true,
        results: [],
        variables: { orderId: '4471', token: 'tok_9' },
        missing: [],
      }),
      'PUT /runner/environments/:name': (request) => ({
        name: 'Staging',
        variables: (json(request) as { variables: unknown[] }).variables,
      }),
    });
    await newRequest();
    await userEvent.click(part(/^Tests/));
    await userEvent.click(screen.getByRole('button', { name: 'Add variable' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Variable 1 name' }), {
      target: { value: 'orderId' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Variable 1 JSON path' }), {
      target: { value: 'order.orderId' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    const views = screen.getByRole('tablist', { name: 'Response views' });
    await userEvent.click(await within(views).findByRole('tab', { name: /^Tests/ }));
    await screen.findByRole('table', { name: 'Variables copied' });
    expect(
      screen.getByText('Local can’t be changed. Pick another environment to keep these values.'),
    ).toBeInTheDocument();

    await userEvent.click(
      within(await environmentList()).getByRole('button', {
        name: /Staging/,
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Put in Staging' }));
    expect(await screen.findByText('Saved to Staging: 1 updated, 1 added.')).toBeInTheDocument();
    expect(json(calls('PUT', '/runner/environments/Staging')[0] as HttpRequest)).toEqual({
      variables: [
        { name: 'baseUrl', value: 'https://staging.example.com' },
        { name: 'token', secret: true, value: 'tok_9' },
        { name: 'orderId', value: '4471' },
      ],
    });
  });
});

describe('Environments', () => {
  const manage = async () => {
    await environmentList();
    await userEvent.click(screen.getByRole('button', { name: 'Manage environments' }));
  };
  const nav = () => screen.getByRole('navigation', { name: 'Environment list' });

  it('says secret values are in the .data folder by default', async () => {
    setup();
    await manage();
    expect(screen.getByText(/kept in this backend’s .data folder/)).toBeInTheDocument();
  });

  it('says secret values are in the keychain when the engine keeps them there', async () => {
    setup({
      'GET /runner/environments': () => ({ environments, problems: [], secretsIn: 'keychain' }),
    });
    await manage();
    expect(await screen.findByText(/kept in this Mac’s keychain/)).toBeInTheDocument();
  });

  it('keeps the token of a login as Local’s {{token}}, and forgets it', async () => {
    let signedIn = false;
    const local = (): RunnerEnvironment => ({
      name: 'Local',
      builtIn: true,
      variables: [
        { name: 'baseUrl', value: 'https://127.0.0.1:8556' },
        ...(signedIn ? [{ name: 'token', secret: true, hasValue: true }] : []),
      ],
    });
    const { calls } = setup({
      'GET /runner/environments': () => ({ environments: [local()], problems: [] }),
      'POST /runner/send': () => {
        signedIn = true;
        return { ...okResponse, localToken: 'saved' };
      },
      'DELETE /runner/local-token': () => {
        signedIn = false;
        return { removed: true };
      },
    });
    await newRequest();
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), {
      target: { value: '{{baseUrl}}/auth/login' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(
      await screen.findByText(
        'Signed in: the token is kept as {{token}} in Local, for the requests you send next.',
      ),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(calls('GET', '/runner/environments').length).toBeGreaterThan(1);
    });
    await manage();
    expect(await screen.findByText(/kept its token as \{\{token\}\}/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Forget the token' }));
    expect(calls('DELETE', '/runner/local-token')).toHaveLength(1);
    expect(await screen.findByText(/its token is kept here as \{\{token\}\}/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Forget the token' })).toBeNull();
  });

  it('keeps my own values on this machine, over the environment’s', async () => {
    let mine: Record<string, string> = {};
    const staging = (): RunnerEnvironment => ({
      name: 'Staging',
      variables: [
        {
          name: 'baseUrl',
          value: 'https://staging.example.com',
          ...(mine.baseUrl === undefined ? {} : { override: mine.baseUrl }),
        },
        { name: 'token', secret: true, hasValue: true },
      ],
    });
    const { calls } = setup({
      'GET /runner/environments': () => ({
        environments: [environments[0], staging()],
        problems: [],
      }),
      'PUT /runner/environments/:name/overrides': (request) => {
        const sent = (json(request) as { overrides: Record<string, string> }).overrides;
        mine = Object.fromEntries(Object.entries(sent).filter(([, value]) => value !== ''));
        return staging();
      },
    });
    await manage();
    await userEvent.click(within(nav()).getByRole('button', { name: /Staging/ }));
    const mineBox = await screen.findByRole('textbox', { name: 'My value for baseUrl' });
    expect(mineBox).toHaveAttribute('placeholder', 'https://staging.example.com');
    expect(screen.queryByRole('textbox', { name: 'My value for token' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Save my values' })).toBeDisabled();
    fireEvent.change(mineBox, { target: { value: 'http://192.168.1.4:8556' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save my values' }));
    const put = calls('PUT', '/runner/environments/Staging/overrides');
    expect(put).toHaveLength(1);
    expect(json(put[0] as HttpRequest)).toEqual({
      overrides: { baseUrl: 'http://192.168.1.4:8556' },
    });
    expect(await screen.findByText(/1 value is set here/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'My value for baseUrl' })).toHaveValue(
      'http://192.168.1.4:8556',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Clear my values' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save my values' }));
    await waitFor(() => {
      expect(calls('PUT', '/runner/environments/Staging/overrides')).toHaveLength(2);
    });
    expect(await screen.findByText(/Type a value to send with it instead/)).toBeInTheDocument();
  });

  it('gives every request of an environment its headers and auth', async () => {
    let saved: Pick<RunnerEnvironment, 'headers' | 'auth'> = {};
    const staging = (): RunnerEnvironment => ({
      name: 'Staging',
      variables: [{ name: 'token', secret: true, hasValue: true }],
      ...saved,
    });
    const { calls } = setup({
      'GET /runner/environments': () => ({
        environments: [environments[0], staging()],
        problems: [],
      }),
      'PUT /runner/environments/:name/defaults': (request) => {
        saved = json(request) as typeof saved;
        return staging();
      },
    });
    await manage();
    expect(screen.queryByRole('form', { name: 'Headers and auth for every request' })).toBeNull();
    await userEvent.click(within(nav()).getByRole('button', { name: /Staging/ }));
    const form = await screen.findByRole('form', { name: 'Headers and auth for every request' });
    const save = within(form).getByRole('button', { name: 'Save headers and auth' });
    expect(save).toBeDisabled();
    await userEvent.selectOptions(within(form).getByRole('combobox', { name: 'Type' }), 'bearer');
    fireEvent.change(within(form).getByRole('textbox', { name: 'Token' }), {
      target: { value: '{{token}}' },
    });
    await userEvent.click(within(form).getByRole('button', { name: 'Add header' }));
    fireEvent.change(within(form).getByRole('textbox', { name: 'Header 1 name' }), {
      target: { value: 'X-Tenant' },
    });
    fireEvent.change(within(form).getByRole('textbox', { name: 'Header 1 value' }), {
      target: { value: 'acme' },
    });
    await userEvent.click(save);
    const put = calls('PUT', '/runner/environments/Staging/defaults');
    expect(put).toHaveLength(1);
    expect(json(put[0] as HttpRequest)).toEqual({
      headers: [{ name: 'X-Tenant', value: 'acme' }],
      auth: { kind: 'bearer', token: '{{token}}' },
    });
    const again = await screen.findByRole('form', { name: 'Headers and auth for every request' });
    await waitFor(() => {
      expect(within(again).getByRole('textbox', { name: 'Header 1 value' })).toHaveValue('acme');
    });
    expect(within(again).getByRole('textbox', { name: 'Token' })).toHaveValue('{{token}}');
  });

  it('edits an environment, keeping a stored secret, and sets it active', async () => {
    const { calls } = setup({
      'PUT /runner/environments/:name': (request) => ({
        name: 'Staging',
        variables: (json(request) as { variables: unknown[] }).variables,
      }),
    });
    await manage();
    expect(screen.getByRole('heading', { name: 'Local' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Value of baseUrl' })).toHaveAttribute('readonly');
    await userEvent.click(within(nav()).getByRole('button', { name: /Staging/ }));
    expect(screen.getByLabelText('Value of token')).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Add variable' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name of row 3' }), {
      target: { value: 'locale' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Value of locale' }), {
      target: { value: 'ar-EG' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(json(calls('PUT', '/runner/environments/Staging')[0] as HttpRequest)).toEqual({
      variables: [
        { name: 'baseUrl', value: 'https://staging.example.com' },
        { name: 'token', secret: true },
        { name: 'locale', value: 'ar-EG' },
      ],
    });
    await userEvent.click(screen.getByRole('button', { name: 'Set active' }));
    expect(screen.getByRole('button', { name: 'Active' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Back to requests' }));
    expect(
      within(await environmentList()).getByRole('button', {
        name: /Staging/,
      }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('adds variables from pasted .env lines and asks before dropping edits', async () => {
    setup();
    await manage();
    await userEvent.click(within(nav()).getByRole('button', { name: /Staging/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Paste .env' }));
    fireEvent.change(screen.getByRole('textbox', { name: '.env lines' }), {
      target: { value: 'baseUrl=http://localhost:4401\nlocale=ar-EG' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Add these' }));
    expect(screen.getByRole('textbox', { name: 'Value of baseUrl' })).toHaveValue(
      'http://localhost:4401',
    );
    expect(screen.getByRole('textbox', { name: 'Value of locale' })).toHaveValue('ar-EG');
    await userEvent.click(within(nav()).getByRole('button', { name: /Local/ }));
    const dialog = screen.getByRole('alertdialog', { name: 'Discard your edits?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep' }));
    expect(screen.getByRole('heading', { name: 'Staging' })).toBeInTheDocument();
  });

  it('creates a new environment and lists variables the open requests miss', async () => {
    const { calls } = setup({
      'PUT /runner/environments/:name': () => ({ name: 'QA', variables: [] }),
    });
    await newRequest();
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), {
      target: { value: '{{apiHost}}/v1' },
    });
    await manage();
    await userEvent.click(screen.getByRole('button', { name: 'New environment' }));
    const dialog = screen.getByRole('dialog', { name: 'New environment' });
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Environment name' }), 'QA');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(await screen.findByRole('heading', { name: 'QA' })).toBeInTheDocument();
    expect(json(calls('PUT', '/runner/environments/QA')[0] as HttpRequest)).toEqual({
      variables: [],
    });
    expect(
      screen.getByText(/Open requests use a variable not set here: apiHost/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add the 1 missing' }));
    expect(screen.getByRole('textbox', { name: 'Name of apiHost' })).toBeInTheDocument();
  });
  it('copies headers and auth when it duplicates an environment', async () => {
    const staging: RunnerEnvironment = {
      ...(environments[1] as RunnerEnvironment),
      headers: [{ name: 'X-Tenant', value: 'acme' }],
      auth: { kind: 'bearer', token: '{{token}}' },
    };
    const { calls } = setup({
      'GET /runner/environments': () => ({
        environments: [environments[0], staging],
        problems: [],
      }),
      'PUT /runner/environments/:name': () => ({ name: 'Staging copy', variables: [] }),
      'PUT /runner/environments/:name/defaults': (request) => ({
        name: 'Staging copy',
        variables: [],
        ...(json(request) as object),
      }),
    });
    await manage();
    await userEvent.click(within(nav()).getByRole('button', { name: /Staging/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    const dialog = screen.getByRole('dialog', { name: 'Duplicate Staging' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(await screen.findByRole('heading', { name: 'Staging copy' })).toBeInTheDocument();
    expect(calls('PUT', '/runner/environments/Staging%20copy')).toHaveLength(1);
    expect(
      json(calls('PUT', '/runner/environments/Staging%20copy/defaults')[0] as HttpRequest),
    ).toEqual({
      headers: [{ name: 'X-Tenant', value: 'acme' }],
      auth: { kind: 'bearer', token: '{{token}}' },
    });
  });

  it('lists the environment’s headers and auth under a request', async () => {
    const staging: RunnerEnvironment = {
      ...(environments[1] as RunnerEnvironment),
      headers: [
        { name: 'X-Tenant', value: 'acme' },
        { name: 'Accept', value: 'text/plain' },
      ],
      auth: { kind: 'bearer', token: '{{token}}' },
    };
    setup({
      'GET /runner/environments': () => ({
        environments: [environments[0], staging],
        problems: [],
      }),
      'GET /runner/request': () => ({
        ...saved,
        request: { ...saved.request, headers: [{ name: 'accept', value: 'application/json' }] },
      }),
    });
    await userEvent.click(
      await within(await environmentList()).findByRole('button', {
        name: /Staging/,
      }),
    );
    const pane = screen.getByRole('navigation', { name: 'Collections' });
    await userEvent.click(await within(pane).findByRole('button', { name: /List products/ }));
    await userEvent.click(
      within(await screen.findByRole('tablist', { name: 'Request parts' })).getByRole('tab', {
        name: /^Headers/,
      }),
    );
    const note = await screen.findByText(/The environment adds these headers/);
    const list = note.closest('[role="note"]') as HTMLElement;
    expect(list).toHaveTextContent('X-Tenant: acme from the Staging environment');
    expect(list).toHaveTextContent(
      'Accept: text/plain from the Staging environment, replaced by this request’s own',
    );
    await userEvent.click(
      within(screen.getByRole('tablist', { name: 'Request parts' })).getByRole('tab', {
        name: /^Auth/,
      }),
    );
    expect(
      await screen.findByText(/this request uses the Staging environment's/),
    ).toBeInTheDocument();
  });
});

describe('Settings', () => {
  it('sends the request with the settings changed from their defaults', async () => {
    const { calls } = setup();
    await newRequest();
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), {
      target: { value: 'https://example.com' },
    });
    const parts = screen.getByRole('tablist', { name: 'Request parts' });
    await userEvent.click(within(parts).getByRole('tab', { name: /^Settings/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Follow redirects (up to 10)' }));
    const timeout = screen.getByRole('textbox', { name: 'Timeout in seconds' });
    fireEvent.change(timeout, { target: { value: '400' } });
    expect(screen.getByRole('alert')).toHaveTextContent('at most 300 seconds');
    fireEvent.change(timeout, { target: { value: '2.5' } });
    const proxy = screen.getByRole('textbox', { name: 'Proxy' });
    fireEvent.change(proxy, { target: { value: 'socks5://proxy.local:1080' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Only an http:// proxy works');
    fireEvent.change(proxy, { target: { value: 'http://proxy.local:8080' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(within(parts).getByRole('tab', { name: /^Settings/ })).toHaveTextContent('3');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');
    expect(json(calls('POST', '/runner/send')[0] as HttpRequest)).toMatchObject({
      settings: { followRedirects: false, timeoutMs: 2500, proxy: 'http://proxy.local:8080' },
    });
  });
});

describe('AC-M23: UX-15 one list and an environment menu', () => {
  it('AC-M23: UX-15 Collections and History are one list with a switch, and History says when it is empty', async () => {
    setup({ 'GET /runner/history': () => [] });
    const pane = await screen.findByRole('navigation', { name: 'Collections' });
    const list = within(pane).getByRole('radiogroup', { name: 'List' });
    expect(within(list).getByRole('radio', { name: 'Collections' })).toBeChecked();
    expect(await within(pane).findByRole('button', { name: /List products/ })).toBeInTheDocument();
    expect(within(pane).queryByRole('list', { name: 'Environments' })).toBeNull();
    await userEvent.click(within(list).getByRole('radio', { name: 'History' }));
    expect(within(pane).queryByRole('button', { name: /List products/ })).toBeNull();
    expect(within(pane).getByText('Nothing sent yet. Requests you send show up here.')).toBeInTheDocument();
    await userEvent.click(within(list).getByRole('radio', { name: 'Collections' }));
    expect(await within(pane).findByRole('button', { name: /List products/ })).toBeInTheDocument();
  });

  it('AC-M23: UX-15 the toolbar menu picks the environment, opens on the Environment command and closes on Escape', async () => {
    setup();
    const trigger = await screen.findByRole('button', { name: /^Environment:/ });
    expect(trigger).toHaveTextContent('Environment: Local');
    expect(screen.queryByRole('list', { name: 'Environments' })).toBeNull();
    act(() => { requestEnvironmentMenu(); });
    const list = await screen.findByRole('list', { name: 'Environments' });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(list, { key: 'Escape' });
    await waitFor(() => { expect(screen.queryByRole('list', { name: 'Environments' })).toBeNull(); });
    expect(trigger).toHaveFocus();
    await userEvent.click(trigger);
    await userEvent.click(within(await screen.findByRole('list', { name: 'Environments' })).getByRole('button', { name: /Staging/ }));
    expect(screen.queryByRole('list', { name: 'Environments' })).toBeNull();
    expect(screen.getByRole('button', { name: /^Environment:/ })).toHaveTextContent('Environment: Staging');
  });
});

describe('AC-M23: UX-3 Requests at narrow widths', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('shows Response as a tab when the request and response do not fit side by side, and ⌘↵ switches to it', async () => {
    observeWidth(700);
    setup();
    await newRequest();
    fireEvent.change(screen.getByRole('textbox', { name: 'URL' }), { target: { value: '{{baseUrl}}/v1/products' } });
    const views = screen.getByRole('tablist', { name: 'Request and response' });
    expect(within(views).getByRole('tab', { name: 'Request' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('region', { name: 'Response' })).toBeNull();
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'URL' }), { key: 'Enter', metaKey: true });
    expect(within(views).getByRole('tab', { name: 'Response' })).toHaveAttribute('aria-selected', 'true');
    const response = await screen.findByRole('region', { name: 'Response' });
    expect(await within(response).findByText('200 OK')).toBeInTheDocument();
  });
});
