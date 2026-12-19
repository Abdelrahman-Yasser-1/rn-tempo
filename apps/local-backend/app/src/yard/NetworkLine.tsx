import { useQuery } from '@tanstack/react-query';

import { useApi } from '../api/context';
import type { BackendStatus, Definition } from '../api/types';
import { keys, useAdminQuery } from '../hooks/lb';

/**
 * Who can reach a running backend (M2) and whether its certificate still names this Mac's network address (M12).
 * "Reachable on your network at 192.168.x.x" while Listen on your network is on, "This Mac only" while it is off. With
 * `onSettings`, a changed address also gets a short warning that opens Settings, where Server and HTTPS remakes the
 * certificate. Nothing shows for a backend that is not running, or on a team server.
 */
export function NetworkLine({ backend, onSettings }: Readonly<{ backend: BackendStatus; onSettings?: () => void }>) {
  const api = useApi();
  const live = backend.state === 'running' && api.team === null;
  const definition = useAdminQuery<Definition>(backend.path, '/definition', { enabled: live });
  const certs = useQuery({ queryKey: keys.admin(backend.path, 'certs'), queryFn: () => api.certInfo(backend.path), enabled: live });
  if (!live || definition.data === undefined) return null;
  const lan = certs.data?.lan ?? null;
  const network = definition.data.listenOnNetwork !== false;
  const missing = (certs.data?.missingAddresses.length ?? 0) > 0 && backend.scheme === 'https';
  return (
    <>
      <p className="yard-network signal-muted">{network && lan !== null ? `Reachable on your network at ${lan}` : network ? 'Reachable on your network' : 'This Mac only'}</p>
      {missing && onSettings !== undefined ? (
        <p className="yard-network warn" role="status">
          Network address changed.{' '}
          <button type="button" className="signal-quiet" onClick={onSettings}>
            Make a new certificate in Settings
          </button>
        </p>
      ) : null}
    </>
  );
}
