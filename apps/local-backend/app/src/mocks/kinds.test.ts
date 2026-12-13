import { describe, expect, it } from 'vitest';

import type { EndpointDef } from '../api/types';
import { capturedBody, captureReply, clientName, connectedFor, graphqlBody, kindOf, KIND_VIEW_TITLES, lineRoute, liveAddress, messageText, messageValue, prettyJson } from './kinds';

const capture = { id: 'hook', type: 'inbox', method: 'ANY', path: '/hooks/stripe' } as unknown as EndpointDef;

describe('route kinds', () => {
  it('AC-D1-80: names the kinds with their own view, and reads what a capture route responds', () => {
    expect(kindOf({ id: 'g', type: 'graphql', method: 'POST', path: '/graphql' })).toBe('graphql');
    expect(kindOf({ id: 'w', type: 'websocket', method: 'GET', path: '/ws' })).toBe('websocket');
    expect(kindOf({ id: 's', type: 'sse', method: 'GET', path: '/events' })).toBe('sse');
    expect(kindOf(capture)).toBe('capture');
    expect(kindOf({ id: 'p', type: 'static', method: 'GET', path: '/p' })).toBeNull();
    expect(KIND_VIEW_TITLES).toEqual({ graphql: 'Query', websocket: 'Live', sse: 'Live', capture: 'Captured' });
    expect(captureReply(capture)).toEqual({ status: 200, body: { received: true } });
    expect(captureReply({ ...capture, status: 202, body: 'ok' } as unknown as EndpointDef)).toEqual({ status: 202, body: 'ok' });
  });

  it('AC-D1-81: a message is JSON or text, and a saved welcome message keeps the format it was written in', () => {
    expect(messageValue('{"type":"hello"}', 'json')).toEqual({ ok: true, value: { type: 'hello' } });
    expect(messageValue('hello', 'json')).toEqual({ ok: false, message: 'The message is not valid JSON. Pick Text to send it as text.' });
    expect(messageValue('{"type":', 'text')).toEqual({ ok: true, value: '{"type":' });
    expect(messageText(undefined)).toEqual({ text: '', format: 'json' });
    expect(messageText('welcome')).toEqual({ text: 'welcome', format: 'text' });
    expect(messageText({ type: 'hello' })).toEqual({ text: '{\n  "type": "hello"\n}', format: 'json' });
  });

  it('AC-D1-82: builds a GraphQL body and shows JSON and captured bodies indented', () => {
    expect(graphqlBody('{ a }', '', '')).toEqual({ ok: true, body: '{"query":"{ a }"}' });
    expect(graphqlBody('query Q($id: Int) { a(id: $id) }', '{"id":1}', ' Q ')).toEqual({
      ok: true,
      body: '{"query":"query Q($id: Int) { a(id: $id) }","variables":{"id":1},"operationName":"Q"}',
    });
    expect(graphqlBody('{ a }', '{', '')).toEqual({ ok: false, message: 'The variables are not valid JSON.' });
    expect(graphqlBody('{ a }', '[1]', '')).toEqual({ ok: false, message: 'The variables are a JSON object: { "id": 1 }.' });
    expect(prettyJson('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyJson('plain')).toBe('plain');
    expect(capturedBody({ body: '{"id":"evt_1"}', encoding: 'utf8' })).toEqual({ text: '{\n  "id": "evt_1"\n}', json: true });
    expect(capturedBody({ body: 'a=1', encoding: 'utf8' })).toEqual({ text: 'a=1', json: false });
    expect(capturedBody({ body: 'AAEC', encoding: 'base64' })).toEqual({ text: 'AAEC', json: false });
  });

  it('AC-D1-83: names clients, says how long they have been connected and which way each message went', () => {
    const now = Date.parse('2026-12-13T12:00:00Z');
    expect(connectedFor('2026-12-13T11:59:20Z', now)).toBe('40s');
    expect(connectedFor('2026-12-13T11:48:00Z', now)).toBe('12m');
    expect(connectedFor('2026-12-13T09:00:00Z', now)).toBe('3h');
    expect(connectedFor('2026-12-11T12:00:00Z', now)).toBe('2d');
    const clients = [{ id: 'c1', user: 'emily', connectedAt: '', ipHash: 'ab12', messagesIn: 0, messagesOut: 0 }];
    expect(clientName(clients[0] ?? { id: '' })).toBe('emily');
    expect(clientName({ id: 'c2' })).toBe('c2');
    expect(lineRoute({ direction: 'out' }, clients)).toEqual({ text: '↓ to all', tone: 'out' });
    expect(lineRoute({ direction: 'out', clientId: 'c1' }, clients)).toEqual({ text: '↓ to emily', tone: 'out' });
    expect(lineRoute({ direction: 'in', clientId: 'c9' }, clients)).toEqual({ text: '↑ c9', tone: 'in' });
    expect(lineRoute({ direction: 'event' }, clients)).toEqual({ text: '↓ data change', tone: 'out' });
    expect(lineRoute({ direction: 'system', clientId: 'c1' }, clients)).toEqual({ text: '· emily', tone: 'quiet' });
    expect(liveAddress('https://localhost:8556/ws', 'websocket')).toBe('wss://localhost:8556/ws');
    expect(liveAddress('http://localhost:8556/events', 'sse')).toBe('http://localhost:8556/events');
  });
});
