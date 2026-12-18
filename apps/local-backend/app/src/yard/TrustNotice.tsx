import type { BackendStatus } from '../api/types';
import { errorMessage } from '../lib/errors';
import { HelpLink } from '../guide/HelpLink';
import { useTrust } from '../hooks/trust';
import { Icon } from './Icon';

/**
 * The folder trust banner (M1): shown on every place of a running backend whose folder runs handler code and is not
 * trusted yet. Only the owner can answer, so any other role sees nothing (the routes are owner-only).
 */
export function TrustNotice({ backend, owner }: Readonly<{ backend: BackendStatus; owner: boolean }>) {
  const { info, blocked, set } = useTrust(backend, owner);
  if (!blocked || info === undefined || info.handlers === 0) return null;
  return (
    <div className="yard-simbar yard-trustbar" role="status" aria-label="Folder trust">
      <Icon name="lock" />
      <p>
        <strong>This folder runs code from <code>handlers/</code>.</strong> Trust it to run handlers.{' '}
        <HelpLink page="reference-local-security">Learn more</HelpLink>
        {set.error === null ? null : <span role="alert"> {errorMessage(set.error)}</span>}
      </p>
      <button type="button" className="yard-simbar-act" disabled={set.isPending} onClick={() => { set.mutate(true); }}>
        Trust folder
      </button>
    </div>
  );
}
