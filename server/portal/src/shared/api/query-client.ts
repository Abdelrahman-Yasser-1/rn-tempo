import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { ApiError } from './request.ts';

export const SESSION_KEY = ['session'] as const;

/** Forgets everything this person saw. Every page then asks to sign in. */
export function endSession(client: QueryClient): void {
  // The session itself stays in the cache as `null`: the page watches it, and would not see it go.
  client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== SESSION_KEY[0] });
  client.setQueryData(SESSION_KEY, null);
}

const isSignedOut = (error: Error) => error instanceof ApiError && error.status === 401;

export function createQueryClient(): QueryClient {
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (isSignedOut(error)) {
          endSession(client);
        }
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _result, mutation) => {
        // Wrong details at the sign-in are 401 as well. Nobody was signed in then.
        if (isSignedOut(error) && mutation.options.mutationKey?.[0] !== SESSION_KEY[0]) {
          endSession(client);
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        // Only what may be better a moment later: no answer, or a failure of the server.
        retry: (count, error) =>
          count < 2 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
      },
    },
  });
  return client;
}
