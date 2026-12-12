import { useQuery } from '@tanstack/react-query';

import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { keys } from '../hooks/lb';
import { addressRows } from '../lib/addresses';
import { CopyButton } from '../ui/CopyButton';
import { Modal } from '../ui/Modal';
import { QrCode } from '../ui/QrCode';

/** T17.F4: the phone's API address as a QR code, and over HTTPS the CA download too, for a phone on the same Wi-Fi. */
export function DeviceQrSheet({
  backend,
  onClose,
}: {
  backend: BackendStatus;
  onClose: () => void;
}) {
  const api = useApi();
  const running = backend.state === 'running';
  const certs = useQuery({
    queryKey: keys.admin(backend.path, 'certs'),
    queryFn: () => api.certInfo(backend.path),
    enabled: running,
  });
  const phone =
    addressRows(backend, certs.data?.lan ?? null).find((row) => row.label === 'Phone on Wi-Fi')
      ?.url ?? null;
  return (
    <Modal title={`Device QR for ${backend.name}`} onClose={onClose}>
      {!running ? (
        <p>Start {backend.name} to show its QR code.</p>
      ) : certs.isPending ? (
        <p role="status">Checking network address…</p>
      ) : phone === null ? (
        <p>
          This Mac is not on a Wi-Fi or wired network, so a phone can&apos;t reach {backend.name}.
        </p>
      ) : (
        <div className="signal-device-qr">
          <div className="signal-qr">
            <QrCode text={phone} label="QR code for the phone API address" />
            <p>
              <code>{phone}</code> <CopyButton text={phone} />
            </p>
            <p className="signal-muted">Scan on a phone on the same Wi-Fi network.</p>
          </div>
          {backend.scheme === 'https' && (
            <div className="signal-qr">
              <QrCode text={`${phone}/__ca.pem`} label="QR code to download the CA on a phone" />
              <p className="signal-muted">
                Install this CA on the phone first, so it trusts the backend&apos;s HTTPS. Connect,
                then Devices, has the steps.
              </p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
