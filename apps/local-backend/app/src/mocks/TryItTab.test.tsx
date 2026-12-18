import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Role } from '../api/team';
import type { Definition, EndpointDef, HttpRequest, RequestEntry } from '../api/types';
import { ToastProvider } from '../components/Toast';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, reply, renderWithApi, RUNNING } from '../test/fakeApi';
import { observeWidth } from '../test/resize';
import { MocksScreen } from './MocksScreen';

const checkout: EndpointDef = {
  id: 'post.checkout',
  type: 'static',
  method: 'POST',
  path: '/checkout',
  status: 201,
  scenarios: { declined: { status: 402, body: { error: 'card_declined' } } },
  request: {
    query: { type: 'object', properties: { currency: { type: 'string', example: 'EGP' } } },
    headers: [{ name: 'Idempotency-Key', required: true, example: 'c0ffee-02' }],
    example: { cartId: 'crt_77' },
  },
};
const definition: Definition = {
  name: 'shop',
  basePath: '/v1',
  endpoints: [checkout, { id: 'get.items', type: 'static', method: 'GET', path: '/items', status: 200 }],
};

const entry = (id: number, method: string, url: string, extra: Partial<RequestEntry> = {}): RequestEntry => ({
  id,
  at: '2026-12-13T10:00:00.000Z',
  method,
  url,
  status: 201,
  ms: 4,
  req: { headers: {}, body: undefined },
  res: { headers: {}, body: undefined },
  ...extra,
});

function setup({ role = 'owner', sent = entry(10, 'POST', '/v1/checkout?currency=EGP', { status: 402, scenario: 'declined', matchedBy: 'when', res: { headers: { 'content-type': 'application/json', 'x-request-id': 'r1' }, body: undefined } }) }: { role?: Role; sent?: RequestEntry } = {}) {
  let current = definition;
  const log: RequestEntry[] = [entry(1, 'POST', '/v1/checkout', { status: 201, ms: 31 }), entry(2, 'GET', '/v1/items')];
  const calls = { puts: [] as HttpRequest[], tokens: [] as string[] };
  const api = makeApi({
    admin: adminRoutes({
      'GET /definition': () => current,
      'GET /scenarios': () => ({ active: {}, endpoints: [{ id: 'post.checkout', scenarios: ['declined'] }] }),
      'GET /stats': () => ({ requestsPerMinute: 0, total: 0, errors: 0, errorRate: 0, collections: {}, endpoints: [] }),
      'GET /users': () => ({
        users: [
          { id: 4, username: 'mona', email: 'mona@acme.test', firstName: 'Mona', lastName: 'S', disabled: false, hasPassword: true, createdAt: '' },
          { id: 5, username: 'gone', email: 'gone@acme.test', firstName: 'G', lastName: 'O', disabled: true, hasPassword: true, createdAt: '' },
        ],
        total: 2,
        skip: 0,
        limit: 100,
      }),
      'POST /users/:id/token': (_request, params) => {
        calls.tokens.push(params.id ?? '');
        return { accessToken: `test.access.token.for.user${params.id ?? ''}`, expiresInMins: 60 };
      },
      'GET /requests': (request) => {
        const after = Number(new URLSearchParams(request.path.split('?')[1] ?? '').get('after') ?? 0);
        return log.filter((item) => item.id > after);
      },
      'PUT /endpoints/:id': (request, params) => {
        calls.puts.push(request);
        const next = JSON.parse(request.body ?? '{}') as EndpointDef;
        current = { ...current, endpoints: (current.endpoints ?? []).map((item) => (item.id === params.id ? next : item)) };
        return { ok: true };
      },
    }),
    tryIt: vi.fn(() => {
      log.push(sent);
      return Promise.resolve({ ...reply({ error: 'card_declined' }, sent.status), ms: 124 });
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
  return { api, calls, log };
}

const openTryIt = async () => {
  await userEvent.click(await screen.findByRole('tab', { name: 'Try it' }));
  return screen.getByRole('form', { name: 'Request' });
};
const send = async () => {
  await userEvent.click(within(screen.getByRole('form', { name: 'Request' })).getByRole('button', { name: /^Send/ }));
};

const writeText = vi.fn(() => Promise.resolve());
Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
beforeEach(() => {
  document.documentElement.dataset.os = 'macos';
});
afterEach(() => {
  delete document.documentElement.dataset.os;
  writeText.mockClear();
});

describe('Mocks Try it', () => {
  it('AC-D1-48: prefills the request from Request, edits it and sends it through the engine with ⌘↵', async () => {
    const { api } = setup();
    const form = await openTryIt();
    expect(within(form).getByRole('combobox', { name: 'Method' })).toHaveValue('POST');
    expect(within(form).getByText('https://localhost:8556')).toBeInTheDocument();
    expect(within(form).getByRole('textbox', { name: 'Path' })).toHaveValue('/v1/checkout');
    expect(within(form).getByRole('textbox', { name: 'Query param name 1' })).toHaveValue('currency');
    expect(within(form).getByRole('textbox', { name: 'Query param value 1' })).toHaveValue('EGP');
    expect(within(form).getByRole('textbox', { name: 'Header name 1' })).toHaveValue('Idempotency-Key');
    expect(within(form).getByRole('textbox', { name: 'Header name 2' })).toHaveValue('Content-Type');
    expect(within(form).getByRole('textbox', { name: 'Request body' })).toHaveValue(JSON.stringify({ cartId: 'crt_77' }, null, 2));
    expect(within(form).getByText(/Try it sends only Accept, Authorization, Content-Type and X-Tempo-Scenario, so Idempotency-Key is left out/)).toBeInTheDocument();
    await userEvent.type(within(form).getByRole('textbox', { name: 'Query param value 1' }), 'X');
    await userEvent.click(within(form).getByRole('button', { name: '+ Add header' }));
    await userEvent.type(within(form).getByRole('textbox', { name: 'Header name 3' }), 'Accept');
    await userEvent.type(within(form).getByRole('textbox', { name: 'Header value 3' }), 'application/json');
    await userEvent.click(within(form).getByRole('textbox', { name: 'Path' }));
    await userEvent.keyboard('{Meta>}{Enter}{/Meta}');
    await waitFor(() => {
      expect(api.tryIt).toHaveBeenCalledTimes(1);
    });
    expect(api.tryIt).toHaveBeenCalledWith('/work/shop', {
      method: 'POST',
      path: '/v1/checkout?currency=EGPX',
      headers: [
        ['Content-Type', 'application/json'],
        ['Accept', 'application/json'],
      ],
      body: JSON.stringify({ cartId: 'crt_77' }, null, 2),
    });
    expect(await screen.findByRole('region', { name: 'Response' })).toHaveTextContent('402');
  });

  it('AC-D1-49: Act as issues a token for an app user and signs the request in; Nobody removes it', async () => {
    const { api, calls } = setup();
    const form = await openTryIt();
    const actAs = within(form).getByRole('combobox', { name: 'Act as' });
    expect(within(actAs).getByRole('option', { name: 'gone (disabled)' })).toBeDisabled();
    await userEvent.selectOptions(actAs, 'mona');
    expect(await within(form).findByText(/Token issued for mona at/)).toBeInTheDocument();
    expect(calls.tokens).toEqual(['4']);
    const signed = within(form).getByRole('table', { name: 'Signed-in header' });
    expect(signed).toHaveTextContent('Authorization');
    expect(signed).not.toHaveTextContent('test.access.token.for.user4');
    await send();
    await waitFor(() => {
      expect(api.tryIt).toHaveBeenCalledTimes(1);
    });
    expect(vi.mocked(api.tryIt).mock.calls[0]?.[1].headers).toContainEqual(['Authorization', 'Bearer test.access.token.for.user4']);
    await userEvent.selectOptions(actAs, 'Nobody');
    expect(within(form).queryByRole('table', { name: 'Signed-in header' })).toBeNull();
    await send();
    await waitFor(() => {
      expect(api.tryIt).toHaveBeenCalledTimes(2);
    });
    expect(vi.mocked(api.tryIt).mock.calls[1]?.[1].headers?.some(([name]) => name === 'Authorization')).toBe(false);
  });

  it('AC-D1-50: the response shows status, time, size, the scenario with its matchedBy, folded headers and a pretty body', async () => {
    setup();
    await openTryIt();
    await send();
    const response = await screen.findByRole('region', { name: 'Response' });
    expect(await within(response).findByText(/Answered by/)).toHaveTextContent('Answered by declined · matched by when: the request met its when conditions.');
    expect(within(response).getByText('Status', { selector: '.signal-sr-only' }).parentElement).toHaveTextContent(/^Status 402$/);
    expect(within(response).getByText('124 ms · 25 B')).toBeInTheDocument();
    expect(within(response).getByLabelText('Response body')).toHaveTextContent(/^\{ "error": "card_declined" \}$/);
    expect(within(response).getByLabelText('Response body').textContent).toBe(JSON.stringify({ error: 'card_declined' }, null, 2));
    expect(within(response).getByText('Headers · 2')).toBeInTheDocument();
    expect(within(response).queryByRole('table', { name: 'Response headers' })).toBeNull();
    await userEvent.click(within(response).getByRole('button', { name: 'Show response headers' }));
    expect(within(response).getByRole('table', { name: 'Response headers' })).toHaveTextContent('x-request-id');
    await userEvent.click(within(response).getByRole('button', { name: 'Hide response headers' }));
    expect(within(response).queryByRole('table', { name: 'Response headers' })).toBeNull();
    await userEvent.click(within(response).getByRole('button', { name: 'Open Responses' }));
    expect(screen.getByRole('tab', { name: 'Responses' })).toHaveAttribute('aria-selected', 'true');
  });

  it('AC-D1-51: copies the request as cURL and the body, and saves the response as a scenario of the route', async () => {
    const { calls } = setup();
    await openTryIt();
    await send();
    const response = await screen.findByRole('region', { name: 'Response' });
    await within(response).findByText(/Answered by/);
    await userEvent.click(within(response).getByRole('button', { name: 'Copy as cURL' }));
    expect(writeText).toHaveBeenLastCalledWith(
      `curl -X POST 'https://localhost:8556/v1/checkout?currency=EGP' -H 'Idempotency-Key: c0ffee-02' -H 'Content-Type: application/json' --data '${JSON.stringify({ cartId: 'crt_77' }, null, 2)}'`,
    );
    await userEvent.click(within(response).getByRole('button', { name: 'Copy body' }));
    expect(writeText).toHaveBeenLastCalledWith(JSON.stringify({ error: 'card_declined' }, null, 2));
    await userEvent.click(within(response).getByRole('button', { name: 'Save as scenario' }));
    const naming = within(response).getByRole('form', { name: 'Save as scenario' });
    const name = within(naming).getByRole('textbox', { name: 'Scenario name' });
    expect(name).toHaveValue('declinedCopy');
    await userEvent.clear(name);
    await userEvent.type(name, 'declined');
    await userEvent.click(within(naming).getByRole('button', { name: 'Save' }));
    expect(await within(naming).findByRole('alert')).toHaveTextContent('This route already has a scenario named "declined".');
    await userEvent.type(name, 'Again');
    await userEvent.click(within(naming).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved the scenario "declinedAgain" on POST /checkout.')).toBeInTheDocument();
    expect(calls.puts).toHaveLength(1);
    expect(calls.puts[0]?.path).toBe('/endpoints/post.checkout');
    const saved = JSON.parse(calls.puts[0]?.body ?? '{}') as EndpointDef;
    expect(saved).toMatchObject({ id: 'post.checkout', status: 201, request: checkout.request });
    expect(saved.scenarios).toEqual({
      declined: { status: 402, body: { error: 'card_declined' } },
      declinedAgain: { status: 402, body: { error: 'card_declined' }, headers: { 'x-request-id': 'r1' } },
    });
  });

  it('AC-D1-52: lists the recent requests your app sent to this route, without Try it’s own or other routes', async () => {
    setup();
    await openTryIt();
    const recent = await screen.findByRole('table', { name: 'Recent from your app' });
    expect(within(recent).getAllByRole('row')).toHaveLength(2);
    expect(recent).toHaveTextContent('/v1/checkout');
    expect(recent).toHaveTextContent('31 ms');
    expect(recent).not.toHaveTextContent('/v1/items');
    await send();
    await within(screen.getByRole('region', { name: 'Response' })).findByText(/Answered by/);
    expect(within(screen.getByRole('table', { name: 'Recent from your app' })).getAllByRole('row')).toHaveLength(2);
  });

  it('AC-D1-53: a viewer sends but cannot act as a user or save a scenario; without a log record the scenario is not guessed', async () => {
    setup({ role: 'viewer', sent: entry(10, 'POST', '/elsewhere') });
    const form = await openTryIt();
    expect(within(form).getByRole('combobox', { name: 'Act as' })).toBeDisabled();
    expect(within(form).getByText('Issuing a token needs the editor role.')).toBeInTheDocument();
    await send();
    const response = await screen.findByRole('region', { name: 'Response' });
    expect(await within(response).findByText(/has no record of this request/)).toBeInTheDocument();
    expect(within(response).queryByText(/Answered by/)).toBeNull();
    expect(within(response).queryByRole('button', { name: 'Save as scenario' })).toBeNull();
    expect(within(response).getByRole('button', { name: 'Copy as cURL' })).toBeInTheDocument();
  });

  it('AC-D1-54: the route menu’s Send opens Try it and sends once, not again when Try it is shown later', async () => {
    const { api } = setup();
    const row = await screen.findByRole('option', { name: /^POST \/checkout/ });
    row.focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Send' }));
    expect(await screen.findByRole('form', { name: 'Request' })).toBeInTheDocument();
    await waitFor(() => {
      expect(api.tryIt).toHaveBeenCalledTimes(1);
    });
    await userEvent.click(screen.getByRole('tab', { name: 'Request' }));
    await userEvent.click(screen.getByRole('tab', { name: 'Try it' }));
    await screen.findByRole('form', { name: 'Request' });
    expect(api.tryIt).toHaveBeenCalledTimes(1);
  });
});

describe('AC-M23: UX-3 Try it at narrow widths', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows Response as a tab when request and response do not fit side by side, and ⌘↵ switches to it', async () => {
    observeWidth(700);
    const { api } = setup();
    const form = await openTryIt();
    expect(within(form).getByRole('group', { name: 'URL' })).toBeInTheDocument();
    const views = within(form).getByRole('tablist', { name: 'Try it views' });
    expect(within(views).getByRole('tab', { name: 'Request' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('region', { name: 'Response' })).toBeNull();
    await userEvent.click(within(form).getByRole('textbox', { name: 'Path' }));
    await userEvent.keyboard('{Meta>}{Enter}{/Meta}');
    await waitFor(() => {
      expect(api.tryIt).toHaveBeenCalledTimes(1);
    });
    expect(within(views).getByRole('tab', { name: 'Response' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('region', { name: 'Response' })).toBeInTheDocument();
  });

  it('AC-M23: UX-3 rule 5: side by side from 800 px (a 420 px request and a 380 px response), as at the default 1180 window', async () => {
    observeWidth(880);
    setup();
    const form = await openTryIt();
    expect(within(form).queryByRole('tablist', { name: 'Try it views' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Response' })).toBeInTheDocument();
  });

  it('AC-M23: UX-3 rule 5: one pixel under 800 px the response becomes a tab', async () => {
    observeWidth(799);
    setup();
    const form = await openTryIt();
    expect(within(form).getByRole('tablist', { name: 'Try it views' })).toBeInTheDocument();
  });

  it('keeps request and response side by side when both fit', async () => {
    observeWidth(1100);
    setup();
    const form = await openTryIt();
    expect(within(form).queryByRole('tablist', { name: 'Try it views' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Response' })).toBeInTheDocument();
  });
});
