import type { BackendStatus } from '../api/types';
import { StatusChip } from '../components';
import { HelpLink } from '../guide/HelpLink';
import { useTrust } from '../hooks/trust';
import { errorMessage } from '../lib/errors';

import { SettingRow } from './parts';

/**
 * Folder trust (M1): whether this backend may run the code in its `handlers/` folder. It saves at once, like Team, because
 * the engine applies it at once. Owner only, as the engine's routes are.
 */
export function TrustSection({ backend }: Readonly<{ backend: BackendStatus }>) {
  const { info, failed, set } = useTrust(backend, true);
  if (failed) return <p className="settings-note">This server does not keep folder trust.</p>;
  if (info === undefined) return <p className="settings-note">Reading the trust state…</p>;
  const asked = info.required;
  return (
    <SettingRow label="Handler code" help={<>Handlers in <code>handlers/</code> run as code on this computer. <HelpLink page="reference-local-security">Learn more</HelpLink></>}>
      <div className="settings-inline">
        {!asked ? (
          <StatusChip tone="neutral" icon="○" text="Not asked" />
        ) : info.trusted ? (
          <StatusChip tone="ok" icon="●" text="Trusted" />
        ) : (
          <StatusChip tone="warn" icon="!" text="Not trusted" />
        )}
        <span className="settings-note">
          {!asked
            ? 'This backend runs handlers without asking.'
            : info.trusted
              ? `${backend.name} may run its ${String(info.handlers)} handler${info.handlers === 1 ? '' : 's'}.`
              : `${String(info.handlers)} handler${info.handlers === 1 ? ' is' : 's are'} blocked until you trust this folder.`}
        </span>
      </div>
      <p className="settings-note">{info.path}</p>
      {!asked ? null : info.trusted ? (
        <div>
          <button type="button" disabled={set.isPending} onClick={() => { set.mutate(false); }}>
            Stop trusting
          </button>
        </div>
      ) : (
        <div>
          <button type="button" className="primary" disabled={set.isPending} onClick={() => { set.mutate(true); }}>
            Trust folder
          </button>
        </div>
      )}
      {set.error === null ? null : <p className="settings-problem" role="alert">{errorMessage(set.error)}</p>}
    </SettingRow>
  );
}
