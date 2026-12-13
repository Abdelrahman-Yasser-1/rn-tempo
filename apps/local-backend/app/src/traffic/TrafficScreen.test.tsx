import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { EventsState, RequestEntry, RequestEvent } from '../api/types';
import { ToastProvider } from '../components';
import { loadDrafts } from '../requests/model';
import { adminRoutes, makeApi, renderWithApi, reply, RUNNING } from '../test/fakeApi';
import { MINUTE } from './traffic';
import { TrafficScreen } from './TrafficScreen';

const entry = (id: number, method: string, url: string, status: number, over: Partial<RequestEntry> = {}): RequestEntry => ({
  id,
  at: new Date(Date.now() - (10 - id) * 1000).toISOString(),
  method,
  url,
  status,
  ms: 5 + id,
  matchedBy: 'normal',
  req: { headers: { authorization: '[REDACTED]' }, body: { password: '[REDACTED]' } },
  res: { body: { ok: true } },
  ...over,
});

function setup(onSettings?: () => void, options: { onOpenRequests?: () => void; saved?: unknown[] } = {}) {
  let push: (event: RequestEvent) => void = () => undefined;
  let state: (event: EventsState) => void = () => undefined;
  const api = makeApi({
    onRequest: (handler) => {
      push = handler;
      return Promise.resolve(() => undefined);
    },
    onEventsState: (handler) => {
      state = handler;
      return Promise.resolve(() => undefined);
    },
    engineLog: vi.fn(() => Promise.resolve(['{"msg":"engine started"}'])),
    saveExport: vi.fn(() => Promise.resolve('/tmp/shop-requests.har')),
    tryIt: vi.fn(() => Promise.resolve(reply({ ok: true }, 201))),
    admin: adminRoutes({
      'POST /runner/save-scenario': (request) => {
        options.saved?.push(JSON.parse(request.body ?? 'null'));
        return reply({ endpointId: 'POST /b', name: 'Added copy', created: true, scenario: { status: 201 }, droppedHeaders: [] }, 201);
      },
    }),
  });
  renderWithApi(
    <ToastProvider label="Notices" dismissLabel="Dismiss">
      <TrafficScreen backend={RUNNING} onSettings={onSettings} onOpenRequests={options.onOpenRequests} />
    </ToastProvider>,
    api,
  );
  return {
    api,
    send: (...items: RequestEntry[]) => {
      act(() => {
        for (const item of items) push({ backend: RUNNING.path, entry: item });
      });
    },
    connect: () => {
      act(() => {
        state({ backend: RUNNING.path, connected: true });
      });
    },
  };
}

const rows = () => within(screen.getByRole('table', { name: 'Requests' })).getAllByRole('row').slice(1);
const line = () => screen.getByText(/kept/);

describe('TrafficScreen', () => {
  it('AC-D3-5: shows live requests newest first, each with who served it and a status shape', async () => {
    const { api, send, connect } = setup();
    await waitFor(() => {
      expect(api.subscribeRequests).toHaveBeenCalledWith(RUNNING.path);
    });
    expect(screen.getByText(/No requests yet/)).toBeInTheDocument();
    connect();
    send(entry(1, 'GET', '/v1/cart', 200), entry(2, 'GET', '/v1/search', 200, { proxied: true, matchedBy: undefined }), entry(3, 'GET', '/v1/nope', 404, { matchedBy: undefined }));
    expect(line()).toHaveTextContent('Live · 3 kept · newest first');
    const [first, second, third] = rows();
    expect(first).toHaveTextContent('/v1/nope');
    expect(first).toHaveTextContent('▲ 404');
    expect(first).toHaveTextContent('No route');
    expect(second).toHaveTextContent('Passthrough');
    expect(third).toHaveTextContent('● 200');
    expect(third).toHaveTextContent('Mock');
    expect(within(screen.getByRole('navigation', { name: 'Traffic sections' })).getByRole('button', { name: 'Live requests 3' })).toHaveAttribute('aria-current', 'page');
  });

  it('AC-D3-6: filters by source, status and text, and clears the filters', () => {
    const { send } = setup();
    send(entry(1, 'GET', '/v1/cart', 200), entry(2, 'POST', '/v1/checkout', 402), entry(3, 'GET', '/v1/search', 200, { proxied: true, matchedBy: undefined }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Served by' })).getByRole('button', { name: 'Passthrough' }));
    expect(rows()).toHaveLength(1);
    expect(line()).toHaveTextContent('3 kept · 1 shown');
    fireEvent.click(within(screen.getByRole('group', { name: 'Served by' })).getByRole('button', { name: 'All' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: '4xx' } });
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('/v1/checkout');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter by path, header or body text' }), { target: { value: 'cart' } });
    expect(screen.getByText(/No requests match these filters/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(rows()).toHaveLength(3);
  });

  it('AC-D3-3: draws the last hour per minute and a bar filters the list to its minute', () => {
    const { send } = setup();
    // The newest row is stamped now, so it falls in the current minute's bar whatever second the test runs at.
    send(entry(1, 'GET', '/old', 200, { at: new Date(Date.now() - 5 * MINUTE).toISOString() }), entry(2, 'GET', '/v1/cart', 500, { at: new Date().toISOString() }));
    expect(screen.getByRole('region', { name: 'Last hour' })).toHaveTextContent('2 in the last hour');
    const bars = within(screen.getByRole('group', { name: 'Requests per minute' })).getAllByRole('button');
    expect(bars).toHaveLength(60);
    const last = bars.at(-1);
    if (last === undefined) throw new Error('No bars');
    expect(last).toHaveAccessibleName(/1 request, 1 error$/);
    expect(last).toHaveAttribute('tabindex', '0');
    fireEvent.click(last);
    expect(last).toHaveAttribute('aria-pressed', 'true');
    expect(rows()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /^Show every minute/ }));
    expect(rows()).toHaveLength(2);
    fireEvent.keyDown(last, { key: 'ArrowLeft' });
    expect(bars.at(-2)).toHaveFocus();
  });

  it('AC-D3-7: Pause holds the list and counts new rows until Resume', () => {
    const { send } = setup();
    send(entry(1, 'GET', '/a', 200));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    send(entry(2, 'GET', '/b', 200), entry(3, 'GET', '/c', 200));
    expect(rows()).toHaveLength(1);
    expect(line()).toHaveTextContent('Paused');
    fireEvent.click(screen.getByRole('button', { name: 'Resume (2 new)' }));
    expect(rows()).toHaveLength(3);
  });

  it('AC-D3-8: Clear empties the list and Undo brings the requests back', () => {
    const { send } = setup();
    send(entry(1, 'GET', '/a', 200), entry(2, 'GET', '/b', 200));
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByText(/No requests yet/)).toBeInTheDocument();
    expect(screen.getByText('Cleared 2 requests.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(rows()).toHaveLength(2);
  });

  it('AC-D3-9: a row opens the request and its response beside the list, and arrows step through', () => {
    const { send } = setup();
    send(
      entry(1, 'GET', '/a', 200),
      entry(2, 'POST', '/b', 201, { scenario: 'Added', matchedBy: 'when', res: { headers: { 'x-request-id': 'r1' }, body: { ok: true } } }),
    );
    fireEvent.click(screen.getByRole('button', { name: '/b' }));
    const detail = screen.getByRole('complementary', { name: 'Request detail' });
    expect(detail).toHaveTextContent('Matched by a when-condition: scenario "Added".');
    expect(within(detail).getByRole('tab', { name: 'Request' })).toHaveAttribute('aria-selected', 'true');
    expect(within(detail).getByLabelText('Request body')).toHaveTextContent('"password": "[REDACTED]"');
    expect(within(detail).queryByRole('table', { name: 'Request headers' })).toBeNull();
    fireEvent.click(within(detail).getByRole('button', { name: 'Show request headers' }));
    expect(within(detail).getByRole('table', { name: 'Request headers' })).toHaveTextContent('authorization[REDACTED]');
    fireEvent.click(within(detail).getByRole('button', { name: 'Hide request headers' }));
    expect(within(detail).queryByRole('table', { name: 'Request headers' })).toBeNull();
    fireEvent.keyDown(within(detail).getByRole('tab', { name: 'Request' }), { key: 'ArrowRight' });
    expect(within(detail).getByRole('tab', { name: 'Response' })).toHaveFocus();
    expect(within(detail).getByLabelText('Response body')).toHaveTextContent('"ok": true');
    expect(detail).toHaveTextContent('Headers · 1');
    fireEvent.click(within(detail).getByRole('tab', { name: 'Timing' }));
    expect(detail).toHaveTextContent('Took7 ms');
    expect(detail.textContent).not.toMatch(/answer/i);
    fireEvent.keyDown(screen.getByRole('button', { name: '/b' }), { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: '/a' })).toHaveFocus();
    expect(screen.getByRole('complementary', { name: 'Request detail' })).toHaveTextContent('GET /a');
    fireEvent.click(screen.getByRole('button', { name: 'Close detail' }));
    expect(screen.queryByRole('complementary', { name: 'Request detail' })).toBeNull();
  });

  it('AC-D3-17: Checks lists the required headers left out and where the request breaks the API spec', () => {
    const { send } = setup();
    send(entry(1, 'POST', '/v1/checkout', 201, { missingHeaders: ['x-api-key'], requestIssues: [{ path: 'body.shipping', message: 'is required' }] }));
    fireEvent.click(screen.getByRole('button', { name: '/v1/checkout' }));
    const detail = screen.getByRole('complementary', { name: 'Request detail' });
    fireEvent.click(within(detail).getByRole('tab', { name: 'Checks 2' }));
    expect(detail).toHaveTextContent('Missing required headers: x-api-key.');
    expect(detail).toHaveTextContent('body.shipping: is required');
  });

  it('AC-D3-14: Replay sends the request again through the backend and selects the new row', async () => {
    const { api, send } = setup();
    send(entry(1, 'GET', '/a', 200), entry(2, 'POST', '/b', 201, { req: { headers: { authorization: '[REDACTED]', 'x-trace': 't1' }, body: { qty: 1 } } }));
    fireEvent.click(screen.getByRole('button', { name: '/b' }));
    const detail = screen.getByRole('complementary', { name: 'Request detail' });
    expect(detail).toHaveTextContent('Replay leaves out authorization: the log hides the value.');
    fireEvent.click(within(detail).getByRole('button', { name: /^Replay/ }));
    await waitFor(() => {
      expect(api.tryIt).toHaveBeenCalledWith(RUNNING.path, { method: 'POST', path: '/b', headers: [['x-trace', 't1']], body: '{"qty":1}' });
    });
    send(entry(3, 'POST', '/b', 201, { ms: 99 }));
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: '/b' })[0]).toHaveAttribute('aria-current', 'true');
    });
    expect(screen.getByRole('complementary', { name: 'Request detail' })).toHaveTextContent('Took99 ms');
    fireEvent.keyDown(screen.getAllByRole('button', { name: '/b' })[0] as HTMLElement, { key: 'r', ctrlKey: true });
    await waitFor(() => {
      expect(api.tryIt).toHaveBeenCalledTimes(2);
    });
  });

  it('AC-D3-15: Save as scenario saves the response on the endpoint that served it', async () => {
    const saved: unknown[] = [];
    const { send } = setup(undefined, { saved });
    send(
      entry(1, 'POST', '/b', 201, { scenario: 'Added', matchedBy: 'when', res: { headers: { 'x-request-id': 'r1' }, body: { id: 7 } } }),
      entry(2, 'GET', '/search', 200, { proxied: true, matchedBy: undefined }),
    );
    fireEvent.click(screen.getByRole('button', { name: '/search' }));
    expect(screen.queryByRole('button', { name: 'Save as scenario' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '/b' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save as scenario' }));
    expect(screen.getByRole('textbox', { name: 'Scenario name' })).toHaveValue('Added copy');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/now has the scenario/)).toBeInTheDocument();
    expect(saved).toEqual([
      { method: 'POST', url: '/b', name: 'Added copy', response: { status: 201, headers: [{ name: 'x-request-id', value: 'r1' }], encoding: 'utf8', body: '{"id":7}' } },
    ]);
  });

  it('AC-D3-16: Open in Requests opens the request as a new tab of Requests', () => {
    localStorage.clear();
    const onOpenRequests = vi.fn();
    const { send } = setup(undefined, { onOpenRequests });
    send(entry(1, 'GET', '/v1/cart?limit=5', 200, { req: { headers: { accept: 'application/json' } } }));
    fireEvent.click(screen.getByRole('button', { name: '/v1/cart?limit=5' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open in Requests' }));
    expect(onOpenRequests).toHaveBeenCalledTimes(1);
    const drafts = loadDrafts(RUNNING.path);
    expect(drafts.tabs).toHaveLength(1);
    expect(drafts.active).toBe(drafts.tabs[0]?.id);
    expect(drafts.tabs[0]?.input.request).toEqual({ method: 'GET', url: '{{baseUrl}}/v1/cart?limit=5', headers: [{ name: 'accept', value: 'application/json' }] });
  });

  it('AC-D3-4: Export HAR saves the shown requests as a HAR file', async () => {
    const { api, send } = setup();
    send(entry(1, 'GET', '/a', 200));
    fireEvent.click(screen.getByRole('button', { name: 'Export HAR' }));
    expect(await screen.findByText('Saved 1 request to /tmp/shop-requests.har.')).toBeInTheDocument();
    expect(api.saveExport).toHaveBeenCalledWith('shop-requests', 'har', expect.stringContaining('"url": "https://localhost:8556/a"'));
  });

  it('AC-D3-10: keeps the server log one click away and Settings in the section list', async () => {
    const onSettings = vi.fn();
    setup(onSettings);
    const nav = screen.getByRole('navigation', { name: 'Traffic sections' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Server log' }));
    expect(await screen.findByText('engine started')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Live requests', hidden: true })).not.toBeVisible();
    fireEvent.click(within(nav).getByRole('button', { name: 'Settings' }));
    expect(onSettings).toHaveBeenCalledTimes(1);
  });

  it('AC-D3-37: puts Send to app under Send in the section list and keeps it open behind the other sections', async () => {
    setup();
    const nav = screen.getByRole('navigation', { name: 'Traffic sections' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Send to app' }));
    expect(await screen.findByRole('heading', { name: 'Send to app' })).toBeVisible();
    expect(within(nav).getByRole('button', { name: 'Send to app' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(within(nav).getByRole('button', { name: /Live requests/ }));
    expect(screen.getByRole('heading', { name: 'Send to app', hidden: true })).not.toBeVisible();
    expect(screen.getByRole('heading', { name: 'Live requests' })).toBeVisible();
  });

  it('AC-D3-10: leaves Settings out for someone who cannot open it', () => {
    setup();
    expect(within(screen.getByRole('navigation', { name: 'Traffic sections' })).queryByRole('button', { name: 'Settings' })).toBeNull();
  });
});
