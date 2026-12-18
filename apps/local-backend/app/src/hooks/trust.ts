import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { adminGet, adminSend } from '../api/client';
import type { FolderTrustInfo } from '../api/admin-api.gen';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';

import { keys } from './lb';

/**
 * Folder trust (M1): `GET /trust` says whether this backend's `handlers/` code may run. The routes are owner-only, so
 * `owner` is false for any other role, and nothing is read or shown then. A failed read (an older engine) shows nothing.
 */
export function useTrust(backend: BackendStatus, owner: boolean) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = keys.admin(backend.path, '/trust');
  const info = useQuery({
    queryKey: key,
    queryFn: () => adminGet<FolderTrustInfo>(api, backend.path, '/trust'),
    enabled: owner && backend.state === 'running',
    retry: false,
  });
  const set = useMutation({
    mutationFn: (trusted: boolean) => adminSend<FolderTrustInfo>(api, backend.path, 'PUT', '/trust', { trusted }),
    onSuccess: (next) => {
      queryClient.setQueryData(key, next);
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.of(backend.path) });
    },
  });
  const data = info.data;
  return { info: data, failed: info.isError, blocked: data !== undefined && data.required && !data.trusted, set };
}
