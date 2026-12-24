import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { disableUser, getUser, listUsers, revokeUserSessions } from 'api/contract/admin/users.ts';

import { request } from '../../shared/api/request.ts';

export function useUsers(search: string, page: number) {
  return useQuery({
    queryKey: ['users', 'list', search, page],
    queryFn: ({ signal }) => request(listUsers, { query: { search, page } }, signal),
    placeholderData: keepPreviousData,
  });
}

export function useUser(id: number) {
  return useQuery({
    queryKey: ['users', 'one', id],
    queryFn: ({ signal }) => request(getUser, { params: { id } }, signal),
  });
}

export type UserAction = 'disable' | 'enable' | 'signOut';

export function useChangeUser(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (action: UserAction) => {
      await (action === 'signOut'
        ? request(revokeUserSessions, { params: { id } })
        : request(disableUser, { params: { id }, body: { disabled: action === 'disable' } }));
    },
    // Also after a failure: somebody else may have changed the user in the meantime.
    onSettled: () => client.invalidateQueries({ queryKey: ['users'] }),
  });
}
