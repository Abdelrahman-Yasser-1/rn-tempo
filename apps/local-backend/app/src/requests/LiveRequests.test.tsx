import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RunnerLiveMessage, RunnerLiveSession, RunnerTree } from '../api/admin-api.gen';
import type { HttpRequest } from '../api/types';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, type RouteHandler } from '../test/fakeApi';

import { RequestsScreen } from './RequestsScreen';

const tree: RunnerTree = { collections: [], problems: [] };
const json = (request: HttpRequest): unknown => JSON.parse(request.body ?? '{}');

function fakeLive(kind: 'websocket' | 'sse') {
  const messages: RunnerLiveMessage[] = [];
  let open = true;
  const session = (): RunnerLiveSession => ({
    id: 'live-1',
    kind,
    url: 'wss://example.com/live',
    state: open ? 'open' : 'closed',
    openedAt: '2026-12-12T10:00:00.000Z',
    status: kind === 'websocket' ? 101 : 200,
    headers: [{ name: 'Upgrade', value: 'websocket' }],
    ...(kind === 'websocket' ? { protocol: 'json' } : {}),
    sent: messages.filter((item) => item.direction === 'out').length,
    received: messages.filter((item) => item.direction === 'in').length,
    lastSeq: messages.length,
  });
  const add = (extra: Partial<RunnerLiveMessage>) => {
    const item: RunnerLiveMessage = {
      seq: messages.length + 1,
      at: '2026-12-12T10:00:01.000Z',
      direction: 'in',
      type: 'text',
      data: '',
      ...extra,
    };
    messages.push(item);
    return item;
  };
  const routes: Record<string, RouteHandler> = {
    'POST /runner/live': () => session(),
    'GET /runner/live/:id': (request) => {
      const after = Number(new URL(request.path, 'http://x').searchParams.get('after') ?? 0);
      return { session: session(), messages: messages.filter((m) => m.seq > after), dropped: 0 };
    },
    'POST /runner/live/:id/send': (request) =>
      add({ direction: 'out', data: (json(request) as { text: string }).text }),
    'DELETE /runner/live/:id': () => {
      open = false;
      return session();
    },
  };
  return { routes, add };
}

function setup(routes: Record<string, RouteHandler>, role: 'viewer' | 'owner' = 'owner') {
  const admin = adminRoutes({
    'GET /runner/requests': () => tree,
    'GET /runner/environments': () => ({ environments: [], problems: [] }),
    'GET /runner/history': () => [],
    ...routes,
  });
  renderWithApi(
    <RoleProvider role={role}>
      <RequestsScreen backend="/work/shop" />
    </RoleProvider>,
    makeApi({ admin }),
  );
  const calls = (method: string, path: string) =>
    vi
      .mocked(admin)
      .mock.calls.filter(
        ([, request]) => request.method === method && request.path.split('?')[0] === path,
      )
      .map(([, request]) => request);
  return { calls };
}

async function openLive(method: 'WS' | 'SSE', url: string) {
  await userEvent.click(
    within(screen.getByRole('navigation', { name: 'Collections' })).getByRole('button', {
      name: 'New request',
    }),
  );
  await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Method' }), method);
  const field = screen.getByRole('textbox', { name: 'URL' });
  await userEvent.clear(field);
  await userEvent.type(field, url);
}

beforeEach(() => {
  window.localStorage.clear();
});

/** Messages arrive with the pane's next read (every 500 ms), which a busy test run can push past the default 1 s. */
const POLLED = { timeout: 3000 };

describe('Live requests', () => {
  it('AC-M23: UX-15 a live request keeps the Response below switch', async () => {
    setup({});
    await openLive('WS', 'wss://example.com/live');
    expect(screen.getByRole('button', { name: 'Response below' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('connects a WebSocket, shows and sends messages, and disconnects', async () => {
    const live = fakeLive('websocket');
    live.add({ direction: 'info', type: 'info', data: 'Connected' });
    live.add({ data: '{"order":7}' });
    const { calls } = setup(live.routes);
    await openLive('WS', 'wss://example.com/live');

    expect(screen.queryByRole('tab', { name: /Body/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Tests/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Connect to open the WebSocket/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Connect/ }));
    const pane = screen.getByRole('region', { name: 'Messages' });
    expect(
      await within(pane).findByText('Connected', { selector: 'strong' }, POLLED),
    ).toBeInTheDocument();
    expect(json(calls('POST', '/runner/live')[0] as HttpRequest)).toEqual({
      kind: 'websocket',
      request: { method: 'GET', url: 'wss://example.com/live', headers: [] },
    });
    expect(await within(pane).findByText('{"order":7}', {}, POLLED)).toBeInTheDocument();

    await userEvent.click(within(pane).getByText('{"order":7}'));
    expect(within(pane).getByText(/"order": 7/)).toBeInTheDocument();

    await userEvent.selectOptions(
      within(pane).getByRole('combobox', { name: 'Message format' }),
      'json',
    );
    const box = within(pane).getByRole('textbox', { name: 'Message' });
    await userEvent.type(box, 'oops');
    await userEvent.click(within(pane).getByRole('button', { name: /Send message/ }));
    expect(within(pane).getByRole('alert')).toHaveTextContent(/Not valid JSON/);
    expect(calls('POST', '/runner/live/live-1/send')).toHaveLength(0);

    await userEvent.clear(box);
    await userEvent.type(box, '"hi"');
    await userEvent.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(() => {
      expect(calls('POST', '/runner/live/live-1/send')).toHaveLength(1);
    });
    expect(await within(pane).findByText('"hi"', {}, POLLED)).toBeInTheDocument();
    // The shortcut in the message box sends the message; it does not disconnect.
    expect(calls('DELETE', '/runner/live/live-1')).toHaveLength(0);

    await userEvent.click(within(pane).getByRole('button', { name: 'Received' }));
    expect(within(pane).queryByText('"hi"')).not.toBeInTheDocument();
    await userEvent.click(within(pane).getByRole('button', { name: 'All' }));

    await userEvent.click(screen.getByRole('button', { name: /^Disconnect/ }));
    expect(await within(pane).findByText('Closed', {}, POLLED)).toBeInTheDocument();
    expect(calls('DELETE', '/runner/live/live-1')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /^Connect/ })).toBeEnabled();
  });

  it('opens an event stream, which keeps its body and has no message box', async () => {
    const live = fakeLive('sse');
    live.add({ type: 'event', event: 'order', eventId: '9', data: 'shipped' });
    const { calls } = setup(live.routes);
    await openLive('SSE', 'https://example.com/events');

    expect(screen.getByRole('tab', { name: /Body/ })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Tests/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Connect/ }));
    const pane = screen.getByRole('region', { name: 'Messages' });
    expect(await within(pane).findByText('shipped', {}, POLLED)).toBeInTheDocument();
    expect(within(pane).getByText('order')).toBeInTheDocument();
    expect(within(pane).queryByRole('textbox', { name: 'Message' })).not.toBeInTheDocument();
    expect((json(calls('POST', '/runner/live')[0] as HttpRequest) as { kind: string }).kind).toBe(
      'sse',
    );

    await userEvent.click(within(pane).getByRole('button', { name: 'Clear' }));
    expect(within(pane).queryByText('shipped')).not.toBeInTheDocument();
  });

  it('writes a live request only in the languages with a realtime client', async () => {
    window.localStorage.setItem('mockyard.requests.codeTarget.v1', 'python');
    const { calls } = setup({
      'POST /runner/code': (request) => {
        const { target } = json(request) as { target: string };
        return {
          target,
          label: 'JavaScript (WebSocket)',
          code: 'const socket = new WebSocket(url);',
        };
      },
    });
    await openLive('WS', 'wss://example.com/live');
    expect(screen.queryByRole('button', { name: /Copy as cURL/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Code' }));
    const languages = await screen.findByRole('radiogroup', { name: 'Language' });
    expect(
      within(languages)
        .getAllByRole('radio')
        .map((radio) => radio.parentElement?.textContent),
    ).toEqual(['JavaScript', 'Swift', 'Kotlin', 'Dart']);
    expect(within(languages).getByRole('radio', { name: 'JavaScript' })).toBeChecked();
    expect(await screen.findByText('const socket = new WebSocket(url);')).toBeInTheDocument();
    expect(
      (json(calls('POST', '/runner/code')[0] as HttpRequest) as { target: string }).target,
    ).toBe('fetch');
  });

  it('says why a connection could not open', async () => {
    const { routes } = fakeLive('websocket');
    setup({
      ...routes,
      'POST /runner/live': () => ({
        status: 400,
        body: JSON.stringify({ detail: 'Live connections need the local engine.' }),
        ms: 1,
        contentType: 'application/json',
      }),
    });
    await openLive('WS', 'wss://example.com/live');
    await userEvent.click(screen.getByRole('button', { name: /^Connect/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Live connections need the local engine.',
    );
  });
});
