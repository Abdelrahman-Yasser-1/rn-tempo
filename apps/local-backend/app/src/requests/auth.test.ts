import { describe, expect, it } from 'vitest';

import type { RunnerRequest } from '../api/admin-api.gen';

import {
  applyAuth,
  authProblem,
  inferAuth,
  readAuth,
  switchAuth,
  wireLine,
  withHeader,
} from './auth';

const base: RunnerRequest = {
  method: 'GET',
  url: '{{baseUrl}}/orders?page=2',
  headers: [{ name: 'Accept', value: 'application/json' }],
};
const empty = { token: '', username: '', password: '', key: '' };

describe('authorization', () => {
  it('writes a Bearer token as the Authorization header, and nothing while it is empty', () => {
    const signed = applyAuth(base, { kind: 'bearer' }, { ...empty, token: '{{authToken}}' });
    expect(signed.headers).toEqual([
      { name: 'Accept', value: 'application/json' },
      { name: 'Authorization', value: 'Bearer {{authToken}}' },
    ]);
    expect(readAuth(signed, { kind: 'bearer' }).token).toBe('{{authToken}}');
    expect(applyAuth(signed, { kind: 'bearer' }, empty).headers).toEqual(base.headers);
  });

  it('encodes Basic sign-in as UTF-8 and reads it back', () => {
    const signed = applyAuth(
      base,
      { kind: 'basic' },
      { ...empty, username: 'zoë', password: 'p:ss' },
    );
    expect(signed.headers[1]).toEqual({ name: 'Authorization', value: 'Basic em/DqzpwOnNz' });
    expect(readAuth(signed, { kind: 'basic' })).toMatchObject({
      username: 'zoë',
      password: 'p:ss',
    });
    expect(inferAuth(signed)).toEqual({ kind: 'basic' });
  });

  it('reads the choice from a saved Authorization header', () => {
    expect(inferAuth(base)).toEqual({ kind: 'none' });
    expect(
      inferAuth({ ...base, headers: [{ name: 'authorization', value: 'bearer abc' }] }),
    ).toEqual({ kind: 'bearer' });
    expect(inferAuth({ ...base, headers: [{ name: 'Authorization', value: 'Basic !!' }] })).toEqual(
      { kind: 'none' },
    );
  });

  it('puts an API key in a header or the query string, and moves it when the place changes', () => {
    const header = { kind: 'apikey', name: 'X-API-Key', place: 'header' } as const;
    const query = { kind: 'apikey', name: 'api_key', place: 'query' } as const;
    const inHeader = applyAuth(base, header, { ...empty, key: 'k 1' });
    expect(inHeader.headers[1]).toEqual({ name: 'X-API-Key', value: 'k 1' });
    const moved = switchAuth(inHeader, header, query);
    expect(moved.headers).toEqual(base.headers);
    expect(moved.url).toBe('{{baseUrl}}/orders?page=2&api_key=k%201');
    expect(readAuth(moved, query).key).toBe('k 1');
    const variable = applyAuth(base, query, { ...empty, key: '{{apiKey}}' });
    expect(variable.url).toBe('{{baseUrl}}/orders?page=2&api_key={{apiKey}}');
  });

  it('takes the old credential out when switching, carrying the secret where it fits', () => {
    const bearer = applyAuth(base, { kind: 'bearer' }, { ...empty, token: 'abc' });
    const none = switchAuth(bearer, { kind: 'bearer' }, { kind: 'none' });
    expect(none.headers).toEqual(base.headers);
    const key = switchAuth(
      bearer,
      { kind: 'bearer' },
      { kind: 'apikey', name: 'X-Key', place: 'header' },
    );
    expect(key.headers).toEqual([...base.headers, { name: 'X-Key', value: 'abc' }]);
  });

  it('warns about variables in Basic sign-in and a header name that is not one', () => {
    expect(authProblem({ kind: 'basic' }, { ...empty, username: '{{user}}' })).toMatch(
      /encoded before/,
    );
    expect(authProblem({ kind: 'apikey', name: 'X Key', place: 'header' }, empty)).toMatch(
      /letters, digits/,
    );
    expect(authProblem({ kind: 'apikey', name: 'X Key', place: 'query' }, empty)).toBeNull();
    expect(authProblem({ kind: 'bearer' }, { ...empty, token: '{{t}}' })).toBeNull();
  });

  it('shows the line it sends with the secret hidden unless asked', () => {
    const signed = applyAuth(base, { kind: 'bearer' }, { ...empty, token: 'eyJhbGciOi' });
    expect(wireLine(signed, { kind: 'bearer' }, false)).toBe('Authorization: Bearer eyJh••••');
    expect(wireLine(signed, { kind: 'bearer' }, true)).toBe('Authorization: Bearer eyJhbGciOi');
    expect(wireLine(base, { kind: 'none' }, false)).toBeNull();
  });

  it('acts as an app user with a token the engine fills in, and reads it back', () => {
    const signed = applyAuth(base, { kind: 'appuser' }, { ...empty, username: ' mona ' });
    expect(signed.headers[1]).toEqual({
      name: 'Authorization',
      value: 'Bearer {{$appUser:mona}}',
    });
    expect(inferAuth(signed)).toEqual({ kind: 'appuser' });
    expect(readAuth(signed, { kind: 'appuser' }).username).toBe('mona');
    expect(wireLine(signed, { kind: 'appuser' }, false)).toBe(
      'Authorization: Bearer (a new token for mona, each send)',
    );
    expect(
      applyAuth(signed, { kind: 'appuser' }, { ...empty, username: 'two words' }).headers,
    ).toEqual(base.headers);
    expect(authProblem({ kind: 'appuser' }, { ...empty, username: 'a b' })).toMatch(/no spaces/);
    expect(switchAuth(signed, { kind: 'appuser' }, { kind: 'bearer' }).headers).toEqual(
      base.headers,
    );
  });

  it('sends the OAuth2 sign-in token kept as {{token}}, and takes it out when switching away', () => {
    const signed = applyAuth(base, { kind: 'oauth2' }, empty);
    expect(signed.headers[1]).toEqual({ name: 'Authorization', value: 'Bearer {{token}}' });
    expect(wireLine(signed, { kind: 'oauth2' }, false)).toBe('Authorization: Bearer {{token}}');
    expect(switchAuth(signed, { kind: 'oauth2' }, { kind: 'none' }).headers).toEqual(base.headers);
  });

  it('sets a header in place and keeps the name as written', () => {
    expect(
      withHeader(
        [
          { name: 'accept', value: 'a' },
          { name: 'X', value: '1' },
        ],
        'Accept',
        'b',
      ),
    ).toEqual([
      { name: 'accept', value: 'b' },
      { name: 'X', value: '1' },
    ]);
  });
});
