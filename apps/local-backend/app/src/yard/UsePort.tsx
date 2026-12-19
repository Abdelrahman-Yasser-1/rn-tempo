import type { BackendStatus } from '../api/types';
import { useEngineActions } from '../hooks/useEngineActions';

/**
 * Starts a backend whose port was taken on the free port the engine suggested (UX-4), so nobody has to find Settings,
 * Port and Save. Shows nothing when there is no suggestion.
 */
export function UsePort({ backend, disabled = false }: Readonly<{ backend: BackendStatus; disabled?: boolean }>) {
  const engine = useEngineActions();
  const port = backend.suggestedPort;
  if (backend.state !== 'error' || port === undefined || port === null) return null;
  return (
    <button
      type="button"
      className="primary"
      disabled={disabled || engine.isPending}
      onClick={() => {
        engine.mutate({ kind: 'start', paths: [backend.path], port });
      }}
    >
      Use port {port}
    </button>
  );
}
