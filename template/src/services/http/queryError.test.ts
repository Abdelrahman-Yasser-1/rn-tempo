import { ApiError } from './errors';
import { getQueryError } from './queryError';

const failed = new ApiError({ code: 'SERVER', message: 'failed' });

describe('getQueryError', () => {
  test.each([
    ['loads', { data: undefined, error: null, fetchStatus: 'fetching' }, null],
    ['has failed', { data: undefined, error: failed, fetchStatus: 'idle' }, failed],
    ['waits, but has something to show', { data: 1, error: null, fetchStatus: 'paused' }, null],
    ['failed to refresh what it shows', { data: 1, error: failed, fetchStatus: 'idle' }, null],
  ] as const)('gives what the query says when it %s', (_when, query, expected) => {
    expect(getQueryError(query)).toBe(expected);
  });

  test('is "no connection" when a new search waits and the rows belong to the old one', () => {
    expect(
      getQueryError({ data: 1, error: null, fetchStatus: 'paused', isPlaceholderData: true }),
    ).toMatchObject({ code: 'NETWORK' });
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
