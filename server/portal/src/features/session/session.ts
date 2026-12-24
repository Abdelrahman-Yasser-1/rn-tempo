import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Permission } from 'api/contract/admin/roles.ts';
import { getPortalSession, signInToPortal, signOutOfPortal } from 'api/contract/admin/session.ts';

import { endSession, SESSION_KEY } from '../../shared/api/query-client.ts';
import { ApiError, request } from '../../shared/api/request.ts';

async function readSession(signal: AbortSignal) {
  try {
    return await request(getPortalSession, {}, signal);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export type Session = NonNullable<Awaited<ReturnType<typeof readSession>>>;

/** Who is signed in. `null` means nobody. */
export function useSession() {
  return useQuery({ queryKey: SESSION_KEY, queryFn: ({ signal }) => readSession(signal) });
}

/** Only below `Shell`, which shows the sign-in page to everybody else. */
export function useSignedIn(): Session {
  const { data } = useSession();
  if (!data) {
    throw new Error('Nobody is signed in');
  }
  return data;
}

/** Hides what would fail. The API is the guard: it checks every request again. */
export function useMay(): (permission: Permission) => boolean {
  const { permissions } = useSignedIn();
  return (permission) => permissions.includes(permission);
}

export function useSignIn() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: SESSION_KEY,
    mutationFn: (body: { email: string; password: string; code: string }) =>
      request(signInToPortal, { body }),
    onSuccess: (session) => client.setQueryData(SESSION_KEY, session),
  });
}

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => request(signOutOfPortal, {}),
    onSuccess: () => {
      endSession(client);
    },
  });
}
