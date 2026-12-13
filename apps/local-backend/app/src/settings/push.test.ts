import { describe, expect, it } from 'vitest';

import { NEW_WEBHOOK, retriesText, webhookBody, webhookFormFrom, type WebhookView } from './push';

const saved: WebhookView = {
  id: 'orders',
  url: 'http://localhost:3000/hooks',
  events: ['products.created', 'orders.*'],
  enabled: false,
  delayMs: 250,
  retries: { max: 5, backoff: 'exponential', baseMs: 2000 },
  headers: { 'X-Team': 'mobile' },
  body: { kind: '{{event.name}}' },
  secretConfigured: true,
};

describe('webhook targets (T17.D4, S5)', () => {
  it('AC-D4-18: a saved target read in full goes back unchanged, keeping its body template and whether it is on', () => {
    const form = webhookFormFrom(saved);
    expect(form).toMatchObject({ editing: 'orders', events: 'products.created, orders.*', retries: '5', firstRetryMs: '2000', delayMs: '250', headers: 'X-Team: mobile' });
    expect(webhookBody(form)).toEqual({
      ok: true,
      body: { id: 'orders', url: 'http://localhost:3000/hooks', events: ['products.created', 'orders.*'], enabled: false, retries: { max: 5, backoff: 'exponential', baseMs: 2000 }, delayMs: 250, headers: { 'X-Team': 'mobile' }, body: { kind: '{{event.name}}' } },
    });
  });

  it('AC-D4-18: refuses what the engine refuses before calling it, and says why', () => {
    const problem = (patch: Partial<typeof NEW_WEBHOOK>) => {
      const result = webhookBody({ ...NEW_WEBHOOK, id: 'orders', url: 'http://localhost:3000/hooks', ...patch });
      return result.ok ? null : result.problem;
    };
    expect(problem({})).toBeNull();
    expect(problem({ id: 'Orders' })).toMatch(/starts with a lowercase letter/);
    expect(problem({ url: ' ' })).toBe('Write the address the events are sent to.');
    expect(problem({ events: 'products created' })).toMatch(/^products created is not an event/);
    expect(problem({ retries: '11' })).toBe('Retries is a number from 0 to 10.');
    expect(problem({ firstRetryMs: '5' })).toBe('The first retry waits 10 to 60000 milliseconds.');
    expect(problem({ delayMs: '90000' })).toBe('The delay is 0 to 60000 milliseconds.');
    expect(problem({ headers: 'no colon here' })).toBe('Write headers as "Name: value", one per line.');
    expect(problem({ headers: 'X-Tempo-Event: x' })).toBe('The header X-Tempo-Event is set by the server.');
  });

  it('AC-D4-18: says how a target retries, each wait doubling up to five minutes', () => {
    expect(retriesText({ max: 0, baseMs: 1000 })).toBe('no retries');
    expect(retriesText({ max: 1, baseMs: 500 })).toBe('1 retry: 500 ms');
    expect(retriesText({ max: 3, baseMs: 1000 })).toBe('3 retries: 1 s, 2 s, 4 s');
    expect(retriesText({ max: 10, baseMs: 60_000 })).toBe('10 retries: 60 s, 120 s, 240 s, …');
  });
});
