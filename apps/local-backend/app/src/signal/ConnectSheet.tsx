import type { ReactNode } from 'react';
import { HelpLink } from '../guide/HelpLink';
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { keys } from '../hooks/lb';
import { useMe } from '../hooks/team';
import { addressRows, type AddressRow } from '../lib/addresses';
import { CopyButton } from '../ui/CopyButton';
import { Modal } from '../ui/Modal';
import { QrCode } from '../ui/QrCode';
export function ConnectSheet({
  backend,
  onClose,
  children,
}: {
  backend: BackendStatus;
  onClose: () => void;
  children?: ReactNode;
}) {
  const api = useApi();
  const me = useMe();
  const certs = useQuery({
    queryKey: keys.admin(backend.path, 'certs'),
    queryFn: () => api.certInfo(backend.path),
    enabled: backend.state === 'running' && api.team === null,
  });
  const rows: AddressRow[] =
    backend.state !== 'running'
      ? []
      : api.team !== null
        ? [
            {
              label: 'Public API',
              url: `${me.data?.publicOrigin ?? window.location.origin}/b/${backend.path}`,
            },
          ]
        : addressRows(backend, certs.data?.lan ?? null);
  const phone = rows.find((row) => row.label === 'Phone on Wi-Fi')?.url ?? null;
  return (
    <Modal title={`Connect to ${backend.name}`} onClose={onClose} wide>
      <div className="signal-connect">
        <div className="signal-section-heading">
          <h3>Your app</h3>

        </div>
        {backend.state !== 'running' ? (
          <p>Start {backend.name} to connect your app.</p>
        ) : (
          <>
            <p className="signal-muted">Use one of these as the API address in your app.</p>
            {certs.isError && <p role="alert">{certs.error.message}</p>}
            <ul className="signal-addresses">
              {rows.map((row) => (
                <li key={row.label}>
                  <strong>{row.label}</strong>
                  {row.url ? (
                    <>
                      <code>{row.url}</code>
                      <CopyButton text={row.url} />
                    </>
                  ) : (
                    <span className="signal-muted">
                      {certs.isPending ? 'Checking network address…' : row.note}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {phone && (
              <div className="signal-qr">
                <QrCode text={phone} label="QR code for the phone API address" />
                <p className="signal-muted">Scan on a phone on the same Wi-Fi network.</p>
              </div>
            )}
          </>
        )}
        <HelpLink page="connect">Learn more</HelpLink>
      </div>
      {children}
    </Modal>
  );
}
