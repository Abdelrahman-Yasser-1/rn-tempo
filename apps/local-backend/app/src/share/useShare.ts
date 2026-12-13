import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ActiveShare, ShareEndReason, ShareExpiry, ShareStatus, ShareVisibility } from '../api/admin-api.gen';
import { AdminError, adminGet, adminSend, type Api } from '../api/client';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { markUsed } from '../guide/usage';
import { keys } from '../hooks/lb';

/** What `POST /share` takes. The team token goes to the engine once and is never read back. */
export type ShareRequest = Readonly<{
  visibility: ShareVisibility;
  expiry: ShareExpiry;
  readOnly: boolean;
  team?: Readonly<{ server: string; token: string }>;
}>;

export const shareKey = (path: string) => keys.admin(path, '/share');

/**
 * A share link opens a backend on this computer to people outside it (T17.I3). A team server's backends already have
 * a public address and their own accounts, so they have no share link.
 */
export function canShare(api: Api): boolean {
  return api.team === null;
}

export const VISIBILITY_NAMES: Record<ShareVisibility, string> = {
  private: 'Anyone with the link',
  team: 'Team members',
  public: 'Anyone',
};

export const EXPIRY_NAMES: Record<ShareExpiry, string> = {
  '1h': '1 hour',
  '8h': '8 hours',
  '24h': '24 hours',
  never: 'Until I stop it',
};

const ENDED: Record<ShareEndReason, string> = {
  revoked: 'you stopped it',
  expired: 'its time ran out',
  'tunnel-closed': 'the tunnel closed',
  'backend-stopped': 'the backend stopped',
};

/** Why the last link ended, said plainly. */
export function endedReason(reason: ShareEndReason): string {
  return ENDED[reason];
}

/** When the link stops by itself, as a time today or a date. */
export function expiresText(share: ActiveShare, now: Date = new Date()): string {
  if (share.expiresAt === null) return 'when you stop it or stop the backend';
  const at = new Date(share.expiresAt);
  const time = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return at.toDateString() === now.toDateString() ? `at ${time}` : `${at.toLocaleDateString([], { weekday: 'short' })} at ${time}`;
}

/** The share link of one running backend: its status, and starting and revoking it. */
export function useShare(backend: BackendStatus) {
  const api = useApi();
  const client = useQueryClient();
  const enabled = canShare(api) && backend.state === 'running';
  const key = shareKey(backend.path);
  const status = useQuery({
    queryKey: key,
    queryFn: () => adminGet<ShareStatus>(api, backend.path, '/share'),
    enabled,
    // The link can end by itself (expiry, a closed tunnel), so an open link is read again now and then.
    refetchInterval: (query) => (query.state.data?.share ? 15_000 : false),
  });
  const start = useMutation({
    mutationFn: (request: ShareRequest) => adminSend<ShareStatus>(api, backend.path, 'POST', '/share', request),
    onSuccess: (data) => {
      client.setQueryData(key, data);
      markUsed('share');
    },
  });
  const revoke = useMutation({
    mutationFn: () => adminSend<ShareStatus>(api, backend.path, 'DELETE', '/share'),
    onSuccess: (data) => {
      client.setQueryData(key, data);
    },
    onError: (error) => {
      // 404: the link had already ended, so read what is there now.
      if (error instanceof AdminError && error.status === 404) void client.invalidateQueries({ queryKey: key });
    },
  });
  /** A stopped backend has no link, whatever was read before it stopped. */
  const share = enabled ? (status.data?.share ?? null) : null;
  return { enabled, status, share, start, revoke };
}
