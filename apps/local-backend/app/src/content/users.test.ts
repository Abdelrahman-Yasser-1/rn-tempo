import { describe, expect, it } from 'vitest';

import { clock, day, expiresIn, lifeLeft, lifetime, maskToken, usersSummary } from './users';

describe('Users and tokens helpers (T17.D2, design D5)', () => {
  it('AC-D2-40: the header counts users and sessions, and lifetimes read in words', () => {
    expect(usersSummary(26, 3)).toBe('26 app users · 3 signed in now');
    expect(usersSummary(1, 0)).toBe('1 app user · 0 signed in now');
    expect(usersSummary(undefined, 2)).toBe('2 signed in now');
    expect(lifetime(45)).toBe('45 min');
    expect(lifetime(60)).toBe('1 hour');
    expect(lifetime(150)).toBe('2 h 30 min');
    expect(lifetime(60 * 24 * 30)).toBe('30 days');
    const now = Date.UTC(2026, 11, 13, 22, 0);
    expect(expiresIn(now + 52 * 60_000 + 10_000, now)).toBe('expires in 52 min');
    expect(expiresIn(now + 20_000, now)).toBe('expires in under a minute');
    expect(expiresIn(now - 1, now)).toBe('expired');
    expect(clock(new Date(2026, 11, 13, 9, 5).getTime())).toBe('09:05');
    expect(day(new Date(2026, 10, 18, 12).toISOString())).toBe('2026-11-18');
    expect(day('not a time')).toBe('not a time');
  });

  it('AC-D2-41: a token shows only its ends, and its bar runs down with its life', () => {
    expect(maskToken('eyJhbGciOiJIUzI1NiJ9.payload.sig8f2a')).toBe(`eyJh${'•'.repeat(12)}8f2a`);
    expect(maskToken('short')).toBe('•••••');
    const issued = { userId: 1, username: 'mona', token: 't', issuedAt: 0, expiresInMins: 60 };
    expect(lifeLeft(issued, 0)).toBe(1);
    expect(lifeLeft(issued, 30 * 60_000)).toBe(0.5);
    expect(lifeLeft(issued, 90 * 60_000)).toBe(0);
  });
});
