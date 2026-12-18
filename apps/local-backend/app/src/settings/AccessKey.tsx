import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { adminGet, adminSend } from '../api/client';
import type { LocalAccessKey } from '../api/admin-api.gen';
import { atLeast } from '../api/team';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { ConfirmDialog } from '../components';
import { keys } from '../hooks/lb';
import { useRole } from '../hooks/team';
import { errorMessage } from '../lib/errors';
import { CopyButton } from '../ui/CopyButton';

import { SettingRow } from './parts';

/** The local access key query, shared by Settings and Connect. Needs the admin role; a viewer's call is not made. */
export function useAccessKey(backend: BackendStatus, enabled: boolean) {
  const api = useApi();
  const admin = atLeast(useRole(), 'admin');
  return useQuery({
    queryKey: keys.admin(backend.path, '/access-key'),
    queryFn: () => adminGet<LocalAccessKey>(api, backend.path, '/access-key'),
    enabled: enabled && admin && backend.state === 'running',
    retry: false,
  });
}

/**
 * The key a local backend asks for when Public API access is Key (M2): shown with Copy and Rotate. A new key takes
 * effect at once and the old one stops working, so Rotate asks first. `saved` is false until the page saves Key mode.
 */
export function AccessKeyRow({ backend, saved }: Readonly<{ backend: BackendStatus; saved: boolean }>) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = useAccessKey(backend, true);
  const [confirm, setConfirm] = useState(false);
  const rotate = useMutation({
    mutationFn: () => adminSend<LocalAccessKey>(api, backend.path, 'POST', '/access-key/rotate'),
    onSuccess: (next) => {
      queryClient.setQueryData(keys.admin(backend.path, '/access-key'), next);
    },
  });
  return (
    <SettingRow label="Access key" help="Send it in the x-tempo-access-key header. Rotating stops the old key at once.">
      {key.isError ? <p className="settings-problem" role="alert">{errorMessage(key.error)}</p> : key.data === undefined ? <p className="settings-note">Reading the key…</p> : (
        <div className="settings-inline">
          <code className="settings-secret" aria-label="Access key">{key.data.key}</code>
          <CopyButton text={key.data.key} name="Copy access key" />
          <button type="button" disabled={rotate.isPending} onClick={() => { setConfirm(true); }}>
            Rotate
          </button>
        </div>
      )}
      {saved ? null : <p className="settings-note">Key mode starts when you save.</p>}
      {rotate.error === null ? null : <p className="settings-problem" role="alert">{errorMessage(rotate.error)}</p>}
      <ConfirmDialog
        open={confirm}
        title="Rotate the access key?"
        description="The old key stops working at once. Update every app that sends it."
        confirmLabel="Rotate"
        cancelLabel="Cancel"
        danger
        onCancel={() => { setConfirm(false); }}
        onConfirm={() => {
          setConfirm(false);
          rotate.mutate();
        }}
      />
    </SettingRow>
  );
}
