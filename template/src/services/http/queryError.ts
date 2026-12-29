import type { FetchStatus } from '@tanstack/react-query';

import { ApiError } from './errors';

type QueryResult = Readonly<{ data: unknown; error: Error | null; fetchStatus: FetchStatus }>;

/**
 * The error a screen shows for a query. Without a connection a request waits instead of failing,
 * and a screen with nothing to show yet would look as if it loads forever.
 */
export function getQueryError({ data, error, fetchStatus }: QueryResult): Error | null {
  return fetchStatus === 'paused' && data === undefined
    ? new ApiError({ code: 'NETWORK', message: 'Offline' })
    : error;
}
