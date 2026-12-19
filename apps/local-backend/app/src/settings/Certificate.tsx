import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useApi } from '../api/context';
import type { BackendStatus, CertInfo, CliOutput } from '../api/types';
import { BRAND } from '../brand';
import { ConfirmDialog } from '../components';
import { keys } from '../hooks/lb';
import { DEVICES_KEY } from '../lib/devices';
import { errorMessage } from '../lib/errors';
import { DevicesPanel } from '../yard/DevicesPanel';

import { SettingRow } from './parts';

/** The first line the certificate command printed, or its error. */
function firstLine(output: CliOutput): string {
  const prefix = `${BRAND.packages.cliUsageName}: `;
  const text = output.code === 0 ? `${output.stdout}\n${output.stderr}` : output.stderr || output.stdout;
  return (
    text
      .split('\n')
      .map((line) => (line.startsWith(prefix) ? line.slice(prefix.length) : line).trim())
      .find((line) => line !== '') ?? (output.code === 0 ? 'Done.' : 'It did not work.')
  );
}

/**
 * Whether HTTPS works (S2): "HTTPS is off" with Create certificate when there is no certificate yet (which also turns
 * HTTPS on, through `onCreated`), "HTTPS is on" with
 * Make a new certificate behind a confirm, and where the local certificate authority is trusted. `https` is the saved
 * or typed choice, `null` while it can't be read (a stopped backend).
 */
export function CertificateRows({ backend, certs, https, onCreated }: { backend: BackendStatus; certs: CertInfo | undefined; https: boolean | null; onCreated?: () => void }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const create = useMutation({
    mutationFn: () => api.engineCli(backend.path, { kind: 'certs' }),
    onMutate: () => {
      setResult(null);
    },
    onSuccess: async (output) => {
      const restart = output.code === 0 && backend.state === 'running' ? ` Restart ${backend.name} to use it.` : '';
      setResult({ ok: output.code === 0, text: `${firstLine(output)}${restart}` });
      // Creating the certificate is how HTTPS gets turned on when there was none (UX-5).
      if (output.code === 0) onCreated?.();
      await queryClient.invalidateQueries({ queryKey: keys.admin(backend.path, 'certs') });
      await queryClient.invalidateQueries({ queryKey: DEVICES_KEY });
    },
    onError: (error) => {
      setResult({ ok: false, text: errorMessage(error) });
    },
  });

  const callout =
    certs === undefined ? (
      <p className="settings-note">Checking the certificate…</p>
    ) : !certs.hasCert ? (
      <div className="settings-callout" data-tone="warn" role="status" aria-label="HTTPS is off">
        <strong>HTTPS is off</strong>
        <p>There is no certificate yet, so {backend.name} responds over plain HTTP.</p>
        <button type="button" className="primary" disabled={create.isPending} onClick={() => { create.mutate(); }}>
          Create certificate
        </button>
      </div>
    ) : certs.missingAddresses.length > 0 ? (
      <div className="settings-callout" data-tone="warn" role="status" aria-label="Network address changed">
        <strong>Your network address changed</strong>
        <p>
          Your network address changed. Make a new certificate so phones trust it.
          <span className="settings-note"> Missing: {certs.missingAddresses.join(', ')}.</span>
        </p>
        <button type="button" className="primary" disabled={create.isPending} onClick={() => { create.mutate(); }}>
          Remake certificate
        </button>
      </div>
    ) : (
      <div className="settings-callout" data-tone={https === false ? undefined : 'ok'} role="status" aria-label={https === false ? 'Certificate ready' : 'HTTPS is on'}>
        <strong>{https === false ? 'Certificate ready' : 'HTTPS is on'}</strong>
        <p>{https === false ? 'HTTPS is turned off above, so the certificate is not used.' : 'The certificate is ready and signed by the local certificate authority.'}</p>
        <button type="button" disabled={create.isPending} onClick={() => { setConfirm(true); }}>
          Make a new certificate…
        </button>
      </div>
    );

  return (
    <>
      <SettingRow label="Certificate" help="Created on this computer. It never leaves it.">
        {callout}
        {result === null ? null : (
          <p className={result.ok ? 'settings-note pass' : 'settings-note fail'} role={result.ok ? 'status' : 'alert'}>
            {result.text}
          </p>
        )}
      </SettingRow>
      <SettingRow label="Trusted on" help="Devices accept HTTPS only when they trust the local certificate authority. Nothing changes a trust store until you press its button.">
        <DevicesPanel backend={backend} lan={certs?.lan ?? null} />
      </SettingRow>
      <ConfirmDialog
        open={confirm}
        title="Make a new certificate?"
        description={`The new certificate replaces the current one the next time ${backend.name} starts. It is signed by the same local certificate authority, so devices that trust it keep trusting it.`}
        confirmLabel="Make a new certificate"
        cancelLabel="Cancel"
        onCancel={() => { setConfirm(false); }}
        onConfirm={() => {
          setConfirm(false);
          create.mutate();
        }}
      />
    </>
  );
}
