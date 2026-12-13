import type { ReactNode } from 'react';

import type { BackendStatus } from '../api/types';

/** A place that reads the engine's admin API needs a running backend; a stopped one gets one sentence. */
export function BackendOnly({ backend, show }: { backend: BackendStatus; show: (path: string) => ReactNode }) {
  if (backend.state !== 'running') return <p>This page needs {backend.name} running.</p>;
  return <>{show(backend.path)}</>;
}
