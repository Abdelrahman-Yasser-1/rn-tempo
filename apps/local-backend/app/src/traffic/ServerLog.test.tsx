import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { BackendStatus } from '../api/types';
import { makeApi, renderWithApi, RUNNING } from '../test/fakeApi';
import { logClock } from './serverLog';
import { ServerLog } from './ServerLog';

const AT = Date.parse('2026-12-13T22:41:00.000Z');
const LINES = [
  JSON.stringify({ level: 30, time: AT, pid: 1, hostname: 'h', name: 'tempo', msg: 'Listening on 8556' }),
  JSON.stringify({ level: 40, time: AT + 2000, pid: 1, hostname: 'h', name: 'tempo', msg: 'handler did not finish', handler: 'cart.ts' }),
  JSON.stringify({ level: 50, time: AT + 4000, pid: 1, hostname: 'h', name: 'tempo', msg: 'request failed', method: 'POST', path: '/v1/checkout' }),
];

function setup(lines: string[] = LINES, backend: BackendStatus = RUNNING) {
  const api = makeApi({
    engineLog: vi.fn(() => Promise.resolve(lines)),
    saveExport: vi.fn(() => Promise.resolve('/tmp/shop-server.log')),
  });
  const view = renderWithApi(<ServerLog backend={backend} />, api);
  return { api, ...view };
}

const items = () => within(screen.getByRole('list', { name: 'Log lines' })).getAllByRole('listitem');
const level = (name: string) => within(screen.getByRole('group', { name: 'Level' })).getByRole('button', { name });

beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('ServerLog', () => {
  it('AC-D3-23: lists the log newest first as time, level and a message, with a summary', async () => {
    setup();
    expect(await screen.findByText('request failed')).toBeInTheDocument();
    const [first, second, third] = items();
    expect(first).toHaveTextContent(logClock(AT + 4000));
    expect(first).toHaveTextContent('■ error');
    expect(first).toHaveTextContent('method: POST · path: /v1/checkout');
    expect(second).toHaveTextContent('▲ warn');
    expect(second).toHaveTextContent('handler did not finish');
    expect(third).toHaveTextContent('● info');
    expect(third).toHaveTextContent('Listening on 8556');
    expect(screen.getByRole('status')).toHaveTextContent('3 lines · 1 warning · 1 error · newest first');
  });

  it('AC-D3-23: says so when the engine has written nothing yet', async () => {
    setup([]);
    expect(await screen.findByText(/The engine has not written anything yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy all' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save as file…' })).toBeDisabled();
  });

  it('AC-D3-24: Raw shows the lines as the engine wrote them, one click away', async () => {
    setup();
    await screen.findByText('request failed');
    fireEvent.click(within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name: 'Raw' }));
    expect(screen.getByLabelText('Raw log').textContent).toBe(LINES.join('\n'));
    expect(screen.queryByRole('list', { name: 'Log lines' })).toBeNull();
    fireEvent.click(within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name: 'Readable' }));
    expect(items()).toHaveLength(3);
  });

  it('AC-D3-24: Copy all copies the raw log and Save as file saves it as a .log file', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { api } = setup();
    await screen.findByText('request failed');
    fireEvent.click(screen.getByRole('button', { name: 'Copy all' }));
    expect(await screen.findByText('Copied 3 lines.')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(LINES.join('\n'));
    fireEvent.click(screen.getByRole('button', { name: 'Save as file…' }));
    expect(await screen.findByText('Saved the server log to /tmp/shop-server.log.')).toBeInTheDocument();
    expect(api.saveExport).toHaveBeenCalledWith('shop-server', 'log', `${LINES.join('\n')}\n`);
  });

  it('AC-D3-25: filters by level and text with one click, and remembers the level for this backend', async () => {
    const first = setup();
    await screen.findByText('request failed');
    fireEvent.click(level('Warnings'));
    expect(level('Warnings')).toHaveAttribute('aria-pressed', 'true');
    expect(items()).toHaveLength(1);
    expect(items()[0]).toHaveTextContent('handler did not finish');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search the log' }), { target: { value: 'nothing like it' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show every line' }));
    expect(items()).toHaveLength(3);
    fireEvent.click(level('Errors'));
    first.unmount();

    setup();
    await screen.findByText('request failed');
    expect(level('Errors')).toHaveAttribute('aria-pressed', 'true');
    expect(items()).toHaveLength(1);
  });

  it('AC-D3-25: another backend starts with every level', async () => {
    window.localStorage.setItem('mockyard.traffic.logLevel.v1', JSON.stringify({ '/work/shop': 'error' }));
    setup(LINES, { ...RUNNING, path: '/work/blog', name: 'blog' });
    await screen.findByText('request failed');
    expect(level('All')).toHaveAttribute('aria-pressed', 'true');
  });

  it('AC-D3-26: reads new lines every three seconds while Follow new lines is on, and stops when it is off', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { api } = setup();
    await screen.findByText('request failed');
    const reads = () => vi.mocked(api.engineLog).mock.calls.length;
    const before = reads();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });
    await waitFor(() => {
      expect(reads()).toBeGreaterThan(before);
    });
    fireEvent.click(screen.getByRole('switch', { name: 'Follow new lines' }));
    expect(screen.getByRole('switch', { name: 'Follow new lines' })).not.toBeChecked();
    const paused = reads();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(9000);
    });
    expect(reads()).toBe(paused);
  });
});
