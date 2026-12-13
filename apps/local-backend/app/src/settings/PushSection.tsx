import type { BackendStatus, Definition } from '../api/types';

import { PushRows } from './PushRows';
import { CaptureInboxRow, WebhookRows } from './WebhookRows';

/**
 * Push and webhooks (S5): the push keys with a test push and its history (admins only, as the engine's routes are), the
 * webhook targets with their retries and deliveries, and the capture inbox. Nothing here is a `backend.json` setting the
 * save bar could hold: keys are secrets, and a target's secret is handed out only when the target itself is saved.
 */
export function PushSection({ backend, definition, canEdit }: { backend: BackendStatus; definition: Definition; canEdit: boolean }) {
  return (
    <>
      {canEdit ? <PushRows backend={backend} /> : <p className="settings-note">Push keys are shown to admins only.</p>}
      <WebhookRows backend={backend} />
      <CaptureInboxRow backend={backend} definition={definition} />
    </>
  );
}
