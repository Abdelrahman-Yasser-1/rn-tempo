import type { BackendStatus } from '../api/types';
import { errorMessage } from '../lib/errors';
import { CopyButton } from '../ui/CopyButton';
import { VISIBILITY_NAMES, expiresText, useShare } from './useShare';

/**
 * An open link in one line, with Copy and Stop sharing, for the backend's Home card (A7) and the Share place. Shows
 * nothing while the backend is not shared.
 */
export function ShareSummary({ backend, onDetails }: { backend: BackendStatus; onDetails?: () => void }) {
  const { share, revoke } = useShare(backend);
  if (share === null) return null;
  return (
    <div className="share-summary" role="group" aria-label={`Share link of ${backend.name}`}>
      <span className="yard-chip live">Shared</span>
      <span className="signal-muted">
        {VISIBILITY_NAMES[share.visibility]}
        {share.readOnly ? ', read only' : ''}, stops {expiresText(share)}
      </span>
      <span className="signal-grow" />
      <CopyButton text={share.link} label="Copy link" />
      {onDetails && (
        <button type="button" className="ghost" onClick={onDetails}>
          Details
        </button>
      )}
      <button
        type="button"
        className="ghost"
        disabled={revoke.isPending}
        aria-label={`Stop sharing ${backend.name}`}
        onClick={() => {
          revoke.mutate();
        }}
      >
        Stop sharing
      </button>
      {revoke.isError && <p role="alert">{errorMessage(revoke.error)}</p>}
    </div>
  );
}
