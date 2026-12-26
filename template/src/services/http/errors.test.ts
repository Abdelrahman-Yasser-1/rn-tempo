import { AxiosError, AxiosHeaders } from 'axios';

import {
  ApiError,
  getErrorMessageKey,
  isFieldRefused,
  isRetryable,
  normalizeError,
} from './errors';

function axiosError(status: number | undefined, data?: unknown, code?: string): AxiosError {
  const config = { headers: new AxiosHeaders() };
  const response =
    status === undefined ? undefined : { status, data, statusText: '', headers: {}, config };
  return new AxiosError('boom', code, config, undefined, response);
}

describe('normalizeError', () => {
  test.each([
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [400, 'VALIDATION'],
    [409, 'VALIDATION'],
    [422, 'VALIDATION'],
    [500, 'SERVER'],
    [503, 'SERVER'],
    [418, 'UNKNOWN'],
  ])('AC-4: HTTP %i maps to %s', (status, code) => {
    const result = normalizeError(axiosError(status, { message: 'server says no' }));

    expect(result).toBeInstanceOf(ApiError);
    expect(result).toMatchObject({ code, status, message: 'server says no' });
  });

  test('AC-4: timeouts map to TIMEOUT for both axios codes', () => {
    expect(normalizeError(axiosError(undefined, undefined, 'ECONNABORTED')).code).toBe('TIMEOUT');
    expect(normalizeError(axiosError(undefined, undefined, 'ETIMEDOUT')).code).toBe('TIMEOUT');
  });

  test('AC-4: a missing response maps to NETWORK', () => {
    expect(normalizeError(axiosError(undefined, undefined, 'ERR_NETWORK')).code).toBe('NETWORK');
  });

  test('falls back to the axios message when the body has none', () => {
    expect(normalizeError(axiosError(500, '<html>')).message).toBe('boom');
  });

  test('passes ApiError through and wraps unknown values', () => {
    const existing = new ApiError({ code: 'FORBIDDEN', message: 'x' });

    expect(normalizeError(existing)).toBe(existing);
    expect(normalizeError(new Error('plain'))).toMatchObject({ code: 'UNKNOWN', message: 'plain' });
    expect(normalizeError('weird')).toMatchObject({ code: 'UNKNOWN' });
  });
});

describe('ApiError.retryAfterSec', () => {
  const refused = (headers: Record<string, string>) => {
    const config = { headers: new AxiosHeaders() };
    const response = { status: 429, data: {}, statusText: '', headers, config };
    return normalizeError(new AxiosError('boom', undefined, config, undefined, response));
  };

  test('keeps the seconds that the server asks to wait', () => {
    expect(refused({ 'retry-after': '3541' }).retryAfterSec).toBe(3541);
  });

  test.each<Record<string, string>>([
    {},
    { 'retry-after': '' },
    { 'retry-after': 'Wed, 21 Oct 2026 07:28:00 GMT' },
  ])('is not set for %j', (headers) => {
    expect(refused(headers).retryAfterSec).toBeUndefined();
  });
});

describe('ApiError.isOperational', () => {
  test.each([
    ['NETWORK', undefined],
    ['TIMEOUT', undefined],
    ['UNAUTHORIZED', 401],
    ['VALIDATION', 422],
    ['SERVER', 503],
    ['UNKNOWN', 418],
  ] as const)('%s (status %s) is operational', (code, status) => {
    expect(new ApiError({ code, message: 'x', status }).isOperational).toBe(true);
  });

  test('an unexpected response shape or error is not operational', () => {
    expect(new ApiError({ code: 'UNKNOWN', message: 'bad shape' }).isOperational).toBe(false);
    expect(normalizeError(new Error('plain')).isOperational).toBe(false);
    expect(normalizeError(axiosError(502)).isOperational).toBe(true);
  });

  test('the flag can be overridden', () => {
    expect(new ApiError({ code: 'SERVER', message: 'x', isOperational: false }).isOperational).toBe(
      false,
    );
  });
});

describe('error helpers', () => {
  test('getErrorMessageKey explains a network failure on a local backend', () => {
    expect(
      getErrorMessageKey(new ApiError({ code: 'NETWORK', message: '', isDevBackend: true })),
    ).toBe('networkDevBackend');
    expect(
      getErrorMessageKey(new ApiError({ code: 'TIMEOUT', message: '', isDevBackend: true })),
    ).toBe('timeout');
  });

  test('getErrorMessageKey maps every code to an errors-namespace key', () => {
    expect(getErrorMessageKey(new ApiError({ code: 'NOT_FOUND', message: '' }))).toBe('notFound');
    expect(getErrorMessageKey(axiosError(undefined, undefined, 'ERR_NETWORK'))).toBe('network');
    expect(getErrorMessageKey(null)).toBe('unknown');
  });

  test('isRetryable is true only for transient failures', () => {
    expect(isRetryable(axiosError(503))).toBe(true);
    expect(isRetryable(axiosError(undefined, undefined, 'ECONNABORTED'))).toBe(true);
    expect(isRetryable(axiosError(undefined, undefined, 'ERR_NETWORK'))).toBe(true);
    expect(isRetryable(axiosError(404))).toBe(false);
    expect(isRetryable(axiosError(401))).toBe(false);
    expect(isRetryable(new Error('bug'))).toBe(false);
  });
});

describe('isFieldRefused', () => {
  const refusal = (details: unknown, code: ApiError['code'] = 'VALIDATION') =>
    new ApiError({ code, message: 'refused', details });

  test.each(['password', 'body.password'])('finds the field in the path %s', (path) => {
    expect(isFieldRefused(refusal({ errors: [{ path, message: 'wrong' }] }), 'password')).toBe(
      true,
    );
  });

  test.each([
    ['another field', { errors: [{ path: 'currentPassword' }] }],
    ['no list of fields', { message: 'wrong' }],
    ['no body', undefined],
  ])('is false for %s', (_, details) => {
    expect(isFieldRefused(refusal(details), 'password')).toBe(false);
  });

  test('is false for anything but a refused request', () => {
    const details = { errors: [{ path: 'password' }] };

    expect(isFieldRefused(refusal(details, 'SERVER'), 'password')).toBe(false);
    expect(isFieldRefused(new Error('boom'), 'password')).toBe(false);
  });
});
