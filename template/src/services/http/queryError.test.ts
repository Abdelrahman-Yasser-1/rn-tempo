import { ApiError } from './errors';
import { getQueryError } from './queryError';

const failed = new ApiError({ code: 'SERVER', message: 'failed' });

describe('getQueryError', () => {
  test.each([
    ['loads', { data: undefined, error: null, fetchStatus: 'fetching' }, null],
    ['has failed', { data: undefined, error: failed, fetchStatus: 'idle' }, failed],
    ['waits, but has something to show', { data: 1, error: null, fetchStatus: 'paused' }, null],
  ] as const)('gives what the query says when it %s', (_when, query, expected) => {
    expect(getQueryError(query)).toBe(expected);
  });

  test.each([null, failed])(
    'is "no connection" when a request waits with nothing to show',
    (error) => {
      expect(getQueryError({ data: undefined, error, fetchStatus: 'paused' })).toMatchObject({
        code: 'NETWORK',
      });
    },
  );
});
