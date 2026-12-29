import type { FetchStatus } from '@tanstack/react-query';

import { ApiError } from './errors';

type QueryResult = Readonly<{
  data: unknown;
  error: Error | null;
  fetchStatus: FetchStatus;
  /** The data belongs to an earlier search or filter (`keepPreviousData`). */
  isPlaceholderData?: boolean;
}>;

/**
 * The error a screen shows in place of its content. With something to show there is none: a failed
 * refresh must not take away what a person is reading. Without a connection a request waits instead
 * of failing, and a screen with nothing to show yet would look as if it loads forever.
 */
export function getQueryError({
  data,
  error,
  fetchStatus,
  isPlaceholderData: isFromBefore = false,
}: QueryResult): Error | null {
  if (data !== undefined && !isFromBefore) {
    return null;
  }
  return fetchStatus === 'paused' ? new ApiError({ code: 'NETWORK', message: 'Offline' }) : error;
}
