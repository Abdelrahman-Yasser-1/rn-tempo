import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { keys } from '../hooks/lb';

export function useEngineActions() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    /** `port` starts on that port in place of the configured one (UX-4's Use port). */
    mutationFn: async (action: { kind: 'start' | 'stop'; paths: readonly string[]; port?: number }) => {
      const results = await Promise.allSettled(
        action.paths.map(async (path) => {
          const status = await (action.kind === 'start'
            ? api.startBackend(path, action.port ?? null)
            : api.stopBackend(path));
          queryClient.setQueryData<BackendStatus[]>(keys.backends, (previous) =>
            previous?.map((backend) => (backend.path === path ? status : backend)),
          );
          return status;
        }),
      );
      const failed = results.filter((result) => result.status === 'rejected');
      if (failed.length)
        throw new Error(
          failed
            .map((result) =>
              result.reason instanceof Error ? result.reason.message : String(result.reason),
            )
            .join('; '),
        );
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.backends });
    },
  });
}
