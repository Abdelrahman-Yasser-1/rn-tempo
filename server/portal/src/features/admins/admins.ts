import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { inviteAdmin, listAdmins, removeInvite, updateAdmin } from 'api/contract/admin/admins.ts';
import type { GRANTABLE_ROLES } from 'api/contract/admin/roles.ts';

import { request } from '../../shared/api/request.ts';

const fetchAdmins = (signal?: AbortSignal) => request(listAdmins, {}, signal);

type Lists = Awaited<ReturnType<typeof fetchAdmins>>;
export type Admin = Lists['admins'][number];
export type Invite = Lists['invites'][number];
export type GrantableRole = (typeof GRANTABLE_ROLES)[number];

export type AdminChange = { admin: Admin } & (
  { role: GrantableRole; disabled?: never } | { disabled: boolean; role?: never }
);

const KEY = ['admins'] as const;

export function useAdmins() {
  return useQuery({ queryKey: KEY, queryFn: ({ signal }) => fetchAdmins(signal) });
}

/** Each change can also touch the other list: a new role withdraws an open invite. */
function useReload() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: KEY });
}

export function useChangeAdmin() {
  return useMutation({
    mutationFn: ({ admin: { id }, role, disabled }: AdminChange) =>
      request(updateAdmin, {
        params: { id },
        body: { ...(role ? { role } : {}), ...(disabled === undefined ? {} : { disabled }) },
      }),
    onSettled: useReload(),
  });
}

export function useInvite() {
  return useMutation({
    mutationFn: (body: { email: string; role: GrantableRole }) => request(inviteAdmin, { body }),
    onSettled: useReload(),
  });
}

export function useWithdraw() {
  return useMutation({
    mutationFn: ({ id }: Invite) => request(removeInvite, { params: { id } }),
    onSettled: useReload(),
  });
}
