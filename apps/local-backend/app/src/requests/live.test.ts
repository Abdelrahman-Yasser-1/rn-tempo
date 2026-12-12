import { describe, expect, it } from 'vitest';

import type { RunnerLiveMessage, RunnerLiveRead, RunnerLiveSession } from '../api/admin-api.gen';

import {
  directionLabel,
  filterMessages,
  fullData,
  liveHides,
  liveKind,
  liveOpenBody,
  MAX_MESSAGES,
  mergeRead,
  messageProblem,
  summary,
} from './live';

const message = (seq: number, extra: Partial<RunnerLiveMessage> = {}): RunnerLiveMessage => ({
  seq,
  at: '2026-12-12T10:00:00.000Z',
  direction: 'in',
  type: 'text',
  data: `message ${String(seq)}`,
  ...extra,
});
const session: RunnerLiveSession = {
  id: 'live-1',
  kind: 'websocket',
  url: 'wss://example.com/live',
  state: 'open',
  openedAt: '2026-12-12T10:00:00.000Z',
  status: 101,
  headers: [],
  sent: 0,
  received: 0,
  lastSeq: 0,
};
const read = (messages: RunnerLiveMessage[], dropped = 0): RunnerLiveRead => ({
  session,
  messages,
  dropped,
});

describe('live requests', () => {
  it('knows the live methods', () => {
    expect(liveKind('WS')).toBe('websocket');
    expect(liveKind('sse')).toBe('sse');
    expect(liveKind('GET')).toBeUndefined();
    expect(liveHides('WS', 'body')).toBe(true);
    expect(liveHides('WS', 'tests')).toBe(true);
    expect(liveHides('SSE', 'body')).toBe(false);
    expect(liveHides('SSE', 'tests')).toBe(true);
    expect(liveHides('POST', 'tests')).toBe(false);
  });

  it('opens a WebSocket with the subprotocols from its header and no body', () => {
    const body = liveOpenBody(
      {
        method: 'WS',
        url: 'wss://example.com/live',
        headers: [
          { name: 'Sec-WebSocket-Protocol', value: 'graphql-ws, json' },
          { name: 'X-Team', value: 'shop' },
        ],
        body: { kind: 'text', text: 'ignored' },
      },
      'Local',
    );
    expect(body).toEqual({
      kind: 'websocket',
      request: {
        method: 'GET',
        url: 'wss://example.com/live',
        headers: [{ name: 'X-Team', value: 'shop' }],
      },
      protocols: ['graphql-ws', 'json'],
      environment: 'Local',
    });
  });

  it('opens an event stream as a GET, or a POST when it has a body', () => {
    const request = { method: 'SSE', url: 'https://example.com/events', headers: [] };
    expect(liveOpenBody(request).request.method).toBe('GET');
    expect(liveOpenBody({ ...request, body: { kind: 'json', text: '{}' } }).request.method).toBe(
      'POST',
    );
    expect(liveOpenBody(request).kind).toBe('sse');
  });

  it('adds only new messages, and keeps the newest 1,000', () => {
    const first = mergeRead([], read([message(1), message(2)]));
    expect(first.map((item) => item.seq)).toEqual([1, 2]);
    const again = mergeRead(first, read([message(2), message(3)]));
    expect(again.map((item) => item.seq)).toEqual([1, 2, 3]);
    // Cleared messages stay gone: what was seen before is not added again.
    expect(mergeRead([], read([message(2), message(3)]), 2).map((item) => item.seq)).toEqual([3]);
    const many = Array.from({ length: MAX_MESSAGES + 5 }, (_, index) => message(index + 1));
    const capped = mergeRead([], read(many));
    expect(capped).toHaveLength(MAX_MESSAGES);
    expect(capped[0]?.seq).toBe(6);
  });

  it('filters by direction and by text, keeping connection notes', () => {
    const messages = [
      message(1, { direction: 'info', type: 'info', data: 'Connected' }),
      message(2, { direction: 'out', data: 'ping' }),
      message(3, { data: 'pong' }),
      message(4, { type: 'event', event: 'order', data: '{"id":7}' }),
    ];
    expect(filterMessages(messages, 'out', '').map((item) => item.seq)).toEqual([1, 2]);
    expect(filterMessages(messages, 'in', '').map((item) => item.seq)).toEqual([1, 3, 4]);
    expect(filterMessages(messages, 'all', 'ORDER').map((item) => item.seq)).toEqual([4]);
  });

  it('describes messages in a line and in full', () => {
    expect(summary(message(1, { data: 'first\nsecond' }))).toBe('first');
    expect(summary(message(1, { data: '' }))).toBe('(empty)');
    expect(summary(message(1, { type: 'binary', data: 'AAEC' }))).toBe('Binary, 3 bytes');
    expect(fullData(message(1, { data: '{"a":1}' }))).toBe('{\n  "a": 1\n}');
    expect(fullData(message(1, { data: 'plain' }))).toBe('plain');
    expect(directionLabel(message(1, { direction: 'out' }))).toEqual({
      arrow: '↑',
      words: 'Sent',
    });
  });

  it('checks a message before it is sent', () => {
    expect(messageProblem('', 'text')).toBe('Write a message first.');
    expect(messageProblem('hello', 'text')).toBeNull();
    expect(messageProblem('{"a":1}', 'json')).toBeNull();
    expect(messageProblem('{"a":', 'json')).toMatch(/^Not valid JSON: /);
  });
});
