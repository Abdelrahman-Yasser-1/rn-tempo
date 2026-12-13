import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { EventsState, RequestEntry, RequestEvent } from '../api/types';
import { ToastProvider } from '../components';
import { makeApi, renderWithApi, RUNNING } from '../test/fakeApi';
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

function setup(onSettings?: () => void) {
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
  });
  renderWithApi(
    <ToastProvider label="Notices" dismissLabel="Dismiss">
      <TrafficScreen backend={RUNNING} onSettings={onSettings} />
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
    send(entry(1, 'GET', '/a', 200), entry(2, 'POST', '/b', 201, { scenario: 'Added', matchedBy: 'when' }));
    fireEvent.click(screen.getByRole('button', { name: '/b' }));
    const detail = screen.getByRole('complementary', { name: 'Request detail' });
    expect(detail).toHaveTextContent('Response body');
    expect(detail).toHaveTextContent('Matched by a when-condition: scenario "Added".');
    expect(detail).toHaveTextContent('[REDACTED]');
    expect(detail.textContent).not.toMatch(/answer/i);
    expect(screen.queryByRole('button', { name: /Open in Request/ })).toBeNull();
    fireEvent.keyDown(screen.getByRole('button', { name: '/b' }), { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: '/a' })).toHaveFocus();
    expect(screen.getByRole('complementary', { name: 'Request detail' })).toHaveTextContent('GET /a');
    fireEvent.click(screen.getByRole('button', { name: 'Close detail' }));
    expect(screen.queryByRole('complementary', { name: 'Request detail' })).toBeNull();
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
    expect(await screen.findByText('{"msg":"engine started"}')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Live requests', hidden: true })).not.toBeVisible();
    fireEvent.click(within(nav).getByRole('button', { name: 'Settings' }));
    expect(onSettings).toHaveBeenCalledTimes(1);
  });

  it('AC-D3-10: leaves Settings out for someone who cannot open it', () => {
    setup();
    expect(within(screen.getByRole('navigation', { name: 'Traffic sections' })).queryByRole('button', { name: 'Settings' })).toBeNull();
  });
});
