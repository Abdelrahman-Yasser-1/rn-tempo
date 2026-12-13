import { describe, expect, it } from 'vitest';

import { cookieEnds, setCookiesOf } from './ResponseCookies';

describe('response cookies', () => {
  it('reads the cookies a response sets, leaving out a header with no name', () => {
    expect(
      setCookiesOf([
        { name: 'Content-Type', value: 'text/plain' },
        { name: 'Set-Cookie', value: 'sid=abc; Path=/; HttpOnly' },
        { name: 'set-cookie', value: 'theme=dark' },
        { name: 'set-cookie', value: 'novalue' },
      ]),
    ).toEqual([
      { name: 'sid', value: 'abc', details: ['Path=/', 'HttpOnly'] },
      { name: 'theme', value: 'dark', details: [] },
    ]);
  });

  it('says when a jar cookie ends', () => {
    const cookie = {
      name: 'a',
      value: '1',
      domain: 'x.test',
      hostOnly: true,
      path: '/',
      secure: false,
      httpOnly: false,
    };
    expect(cookieEnds(cookie)).toBe('When the jar is cleared');
    expect(cookieEnds({ ...cookie, expires: '2031-01-01T00:00:00.000Z' })).toBe(
      new Date('2031-01-01T00:00:00.000Z').toLocaleString(),
    );
  });
});
