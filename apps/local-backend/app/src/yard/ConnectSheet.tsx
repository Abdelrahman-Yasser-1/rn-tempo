import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { HelpLink } from '../guide/HelpLink';
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../api/context';
import type { BackendStatus, Definition } from '../api/types';
import { keys, useAdminQuery } from '../hooks/lb';
import { useMe } from '../hooks/team';
import { addressRows, type AddressRow } from '../lib/addresses';
import { CopyButton } from '../ui/CopyButton';
import { Modal } from '../ui/Modal';
import { QrCode } from '../ui/QrCode';
import { DevicesPanel } from './DevicesPanel';
import { NetworkOffNotice } from './NetworkOffNotice';
import { SharePanel } from '../share/SharePanel';
import { ShareSummary } from '../share/ShareSummary';
import { SnippetsPanel } from './SnippetsPanel';

type Tab = 'app' | 'devices' | 'share';
const TABS: readonly { id: Tab; title: string }[] = [
  { id: 'app', title: 'Your app' },
  { id: 'devices', title: 'Devices' },
  { id: 'share', title: 'Share a link' },
];
export function ConnectSheet({
  backend,
  onClose,
  children,
  onSettings,
}: {
  backend: BackendStatus;
  onClose: () => void;
  children?: ReactNode;
  /** Opens Settings, where Server has Listen on your network. */
  onSettings?: () => void;
}) {
  const api = useApi();
  const me = useMe();
  const [tab, setTab] = useState<Tab>('app');
  // A team server's backends are reached on its public address, so there are no local devices to set up.
  const tabbed = api.team === null;
  const certs = useQuery({
    queryKey: keys.admin(backend.path, 'certs'),
    queryFn: () => api.certInfo(backend.path),
    enabled: backend.state === 'running' && api.team === null,
  });
  const definition = useAdminQuery<Definition>(backend.path, '/definition', {
    enabled: backend.state === 'running' && api.team === null,
  });
  // A backend that listens on this Mac only has no address a phone can reach, so none is shown (M2).
  const networkOff = api.team === null && definition.data?.listenOnNetwork === false;
  const lan = networkOff ? null : (certs.data?.lan ?? null);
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
        : addressRows(backend, lan).filter((row) => !(networkOff && row.label === 'Phone on Wi-Fi'));
  const phone = rows.find((row) => row.label === 'Phone on Wi-Fi')?.url ?? null;
  const pick = (next: Tab) => {
    setTab(next);
    document.getElementById(`signal-connect-tab-${next}`)?.focus();
  };
  const onTabKey = (event: KeyboardEvent) => {
    const index = TABS.findIndex((item) => item.id === tab);
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const next =
      event.key === 'Home'
        ? TABS[0]
        : event.key === 'End'
          ? TABS.at(-1)
          : step
            ? TABS[(index + step + TABS.length) % TABS.length]
            : undefined;
    if (next) {
      event.preventDefault();
      pick(next.id);
    }
  };
  return (
    <Modal title={`Connect to ${backend.name}`} onClose={onClose} wide>
      {tabbed && (
        <div className="tabs small" role="tablist" aria-label="Connect" onKeyDown={onTabKey}>
          {TABS.map((item) => (
            <button
              key={item.id}
              id={`signal-connect-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              aria-controls={`signal-connect-panel-${item.id}`}
              tabIndex={tab === item.id ? 0 : -1}
              onClick={() => {
                setTab(item.id);
              }}
            >
              {item.title}
            </button>
          ))}
        </div>
      )}
      {tabbed && tab === 'share' ? (
        <div
          id="signal-connect-panel-share"
          role="tabpanel"
          aria-labelledby="signal-connect-tab-share"
          className="signal-connect"
        >
          <SharePanel backend={backend} />
        </div>
      ) : tabbed && tab === 'devices' ? (
        <div
          id="signal-connect-panel-devices"
          role="tabpanel"
          aria-labelledby="signal-connect-tab-devices"
          className="signal-connect"
        >
          <DevicesPanel backend={backend} lan={lan} networkOff={networkOff} {...(onSettings ? { onSettings } : {})} />
        </div>
      ) : (
        <div
          className="signal-connect"
          {...(tabbed
            ? {
                id: 'signal-connect-panel-app',
                role: 'tabpanel',
                'aria-labelledby': 'signal-connect-tab-app',
              }
            : {})}
        >
          {/* The tab already says Your app; only the untabbed sheet needs the heading (UX-18). */}
          {!tabbed && (
            <div className="signal-section-heading">
              <h3>Your app</h3>
            </div>
          )}
          {backend.state !== 'running' ? (
            <p>Start {backend.name} to connect your app.</p>
          ) : (
            // Addresses, then the snippet, then the QR codes, which sit in a side column when there is room (UX-18).
            <div className="signal-connect-app">
              <div className="signal-connect-main">
                <p className="signal-muted">Use one of these as the API address in your app.</p>
                {networkOff && <NetworkOffNotice onSettings={onSettings} />}
                {certs.isError && <p role="alert">{certs.error.message}</p>}
                <ul className="signal-addresses" aria-label="Addresses">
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
                {tabbed && (
                  <ShareSummary
                    backend={backend}
                    onDetails={() => {
                      pick('share');
                    }}
                  />
                )}
                {tabbed && <SnippetsPanel backend={backend} lan={lan} networkOff={networkOff} />}
              </div>
              {phone && (
                <div className="signal-connect-qr">
                  <div className="signal-qr">
                    <QrCode text={phone} label="QR code for the phone API address" />
                    <p className="signal-muted">Scan on a phone on the same Wi-Fi network.</p>
                  </div>
                  {backend.scheme === 'https' && (
                    <div className="signal-qr">
                      <QrCode text={`${phone}/__ca.pem`} label="QR code to download the CA on a phone" />
                      <p className="signal-muted">Install this CA on the phone first, so it trusts the backend&apos;s HTTPS.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          <HelpLink page="connect">Learn more</HelpLink>
        </div>
      )}
      {children}
    </Modal>
  );
}
