import { describe, expect, it } from 'vitest';

import { prepareSend, resolveVariables, RunnerSendError, withFolderAuth } from '../src/runner/send.ts';

const request = (value: string) => ({ method: 'GET', url: 'http://127.0.0.1:8555/api/me', headers: [{ name: 'Authorization', value }] });

describe('{{$appUser:<login>}} (Act as app user)', () => {
  it('asks for one token per user and send, and is missing where nothing issues tokens', () => {
    const asked: string[] = [];
    const issue = (login: string) => {
      asked.push(login);
      return `token-for-${login}`;
    };
    const filled = resolveVariables(
      { ...request('Bearer {{$appUser:mona}}'), headers: [...request('Bearer {{ $appUser:mona }}').headers, { name: 'X-Other', value: '{{$appUser:emily@example.com}}' }] },
      {},
      new Date(),
      issue,
    );
    expect(filled.missing).toEqual([]);
    expect(filled.request.headers.map((header) => header.value)).toEqual(['Bearer token-for-mona', 'token-for-emily@example.com']);
    expect(asked).toEqual(['mona', 'emily@example.com']);
    expect(resolveVariables(request('Bearer {{$appUser:mona}}'), {}).missing).toEqual(['$appUser:mona']);
  });

  it('gives the issuer the address the request goes to, variables filled', () => {
    const seen: string[] = [];
    const prepared = prepareSend({ request: { ...request('Bearer {{$appUser:mona}}'), url: '{{baseUrl}}/api/me' }, variables: { baseUrl: 'http://localhost:8555' } }, undefined, undefined, undefined, (login, url) => {
      seen.push(`${login} ${url}`);
      return 'abc';
    });
    expect(seen).toEqual(['mona http://localhost:8555/api/me']);
    expect(prepared.request.headers).toEqual([{ name: 'Authorization', value: 'Bearer abc' }]);
    expect(prepared.written.headers).toEqual([{ name: 'Authorization', value: 'Bearer {{$appUser:mona}}' }]);
  });

  it('passes on why no token was issued', () => {
    expect(() =>
      prepareSend({ request: request('Bearer {{$appUser:gone}}') }, undefined, undefined, undefined, () => {
        throw new RunnerSendError('No app user "gone".');
      }),
    ).toThrow('No app user "gone".');
    expect(() => prepareSend({ request: request('Bearer {{$appUser:mona}}') })).toThrow('No value for {{$appUser:mona}}.');
  });

  it('is what a folder or environment that acts as an app user writes, unless the request signs in itself', () => {
    const bare = { method: 'GET', url: 'http://127.0.0.1:8555/api/me', headers: [] };
    expect(withFolderAuth(bare, { kind: 'appuser', user: 'mona' }).headers).toEqual([{ name: 'Authorization', value: 'Bearer {{$appUser:mona}}' }]);
    expect(withFolderAuth(request('Bearer x'), { kind: 'appuser', user: 'mona' }).headers).toEqual([{ name: 'Authorization', value: 'Bearer x' }]);
  });
});
