import { useState } from 'react';

import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { HelpLink } from '../guide/HelpLink';
import { useBackends } from '../hooks/lb';
import { ShareDialog } from './ShareDialog';
import { ShareSummary } from './ShareSummary';
import { canShare, useShare } from './useShare';
import { Skeleton } from '../ui/Skeleton';

function ShareRow({ backend, onShare }: { backend: BackendStatus; onShare: (backend: BackendStatus) => void }) {
  const { share } = useShare(backend);
  const running = backend.state === 'running';
  return (
    <li className="share-row" aria-label={backend.name}>
      <div className="share-row-head">
        <strong>{backend.name}</strong>
        {!running && <span className="signal-muted">Stopped</span>}
        <span className="signal-grow" />
        {share === null && (
          <button
            type="button"
            disabled={!running}
            title={running ? undefined : 'Start the backend first'}
            onClick={() => {
              onShare(backend);
            }}
          >
            Share a link…
          </button>
        )}
      </div>
      <ShareSummary
        backend={backend}
        onDetails={() => {
          onShare(backend);
        }}
      />
    </li>
  );
}

/** The Share place (I1): every backend with its share link, to open one, copy it or stop it (T17.I3). */
export function ShareScreen() {
  const api = useApi();
  const backends = useBackends();
  const list = backends.data ?? [];
  const [sharing, setSharing] = useState<string | null>(null);
  const open = list.find((backend) => backend.path === sharing);
  return (
    <div className="screen share-screen">
      <h1>Share</h1>
      <p>
        Give someone outside your network a link to a running backend, like forwarding a port. Each link stops when
        its time runs out, when you stop it, or when the backend stops. <HelpLink page="share-a-backend">How share links work</HelpLink>
      </p>
      {!canShare(api) ? (
        <p className="signal-muted">Backends on a team server already have a public address, so they need no share link.</p>
      ) : list.length === 0 ? (
        backends.isLoading ? <Skeleton label="Reading the backends" variant="list" rows={3} /> : <p className="signal-muted">Create or open a backend to share it.</p>
      ) : (
        <ul className="share-rows" aria-label="Backends">
          {list.map((backend) => (
            <ShareRow
              key={backend.path}
              backend={backend}
              onShare={(chosen) => {
                setSharing(chosen.path);
              }}
            />
          ))}
        </ul>
      )}
      {open && (
        <ShareDialog
          backend={open}
          onClose={() => {
            setSharing(null);
          }}
        />
      )}
    </div>
  );
}
