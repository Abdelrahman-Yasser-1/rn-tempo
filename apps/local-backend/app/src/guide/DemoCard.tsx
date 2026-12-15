import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { errorMessage } from '../lib/errors';
import type { Place } from '../yard/signalStore';
import { DEMO_ITEMS, DEMO_SNAPSHOT, freshSnapshot, resetDemo } from './demo';
import './guide.css';

/**
 * The Shop API demo on Home (T17.J3): each part of the sample with where it is and its guide page, and Reset demo,
 * which restores the "Fresh demo" snapshot. A running demo without that snapshot gets one the first time it shows.
 */
export function DemoCard({
  backend,
  onOpen,
  onGuide,
}: Readonly<{ backend: BackendStatus; onOpen: (path: string, place?: Place) => void; onGuide: (page: string) => void }>) {
  const api = useApi();
  const client = useQueryClient();
  const running = backend.state === 'running';
  const fresh = useQuery({
    queryKey: ['demo-fresh', backend.path],
    queryFn: () => freshSnapshot(api, backend.path),
    enabled: running,
    staleTime: Infinity,
    retry: false,
  });
  const reset = useMutation({
    mutationFn: () => resetDemo(api, backend.path),
    onSuccess: () => client.invalidateQueries(),
  });
  return (
    <section className="guide-demo" aria-labelledby="guide-demo-title" data-nudge="demo">
      <h2 id="guide-demo-title">{backend.name}: try each part</h2>
      <p className="signal-muted">A sample shop at /api/v1. Each part opens where it lives, with its guide page.</p>
      <ul aria-label="Parts of the demo">
        {DEMO_ITEMS.map((item) => (
          <li key={item.label}>
            <span>
              <strong>{item.label}:</strong> {item.text}
            </span>
            {item.place !== undefined && (
              <button type="button" className="signal-quiet" aria-label={`Open: ${item.label}`} onClick={() => { onOpen(backend.path, item.place); }}>
                Open
              </button>
            )}
            <button type="button" className="signal-quiet" aria-label={`Learn more: ${item.label}`} onClick={() => { onGuide(item.page); }}>
              Learn more
            </button>
          </li>
        ))}
      </ul>
      <div className="signal-actions">
        <button type="button" disabled={!running || reset.isPending || fresh.isError} onClick={() => { reset.mutate(); }}>
          Reset demo
        </button>
        <span className="signal-muted" role="status">
          {!running
            ? 'Start the demo to reset it.'
            : reset.isSuccess
              ? `Restored "${DEMO_SNAPSHOT}". The state before it is saved as a snapshot, so you can undo this.`
              : reset.isPending
                ? 'Restoring…'
                : ''}
        </span>
      </div>
      {fresh.isError && <p role="alert">{errorMessage(fresh.error)}</p>}
      {reset.isError && <p role="alert">{errorMessage(reset.error)}</p>}
    </section>
  );
}
