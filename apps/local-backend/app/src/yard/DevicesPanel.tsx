import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useApi } from '../api/context';
import { adminGet } from '../api/client';
import type { BackendStatus, CliAction, CliOutput, Device, NetworkDeviceList } from '../api/types';
import { BRAND } from '../brand';
import { StatusChip } from '../components/StatusChip';
import { HelpLink } from '../guide/HelpLink';
import {
  DEVICES_KEY,
  deviceUrl,
  installStep,
  KIND,
  networkDeviceRow,
  networkDevicesKey,
  TRUST,
  trustSummary,
} from '../lib/devices';
import { errorMessage } from '../lib/errors';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { CopyButton } from '../ui/CopyButton';
import { QrCode } from '../ui/QrCode';
import { NetworkOffNotice } from './NetworkOffNotice';

/** The first line a trust command printed, or its error. */
function firstLine(output: CliOutput): string {
  const prefix = `${BRAND.packages.cliUsageName}: `;
  const text =
    output.code === 0 ? `${output.stdout}\n${output.stderr}` : output.stderr || output.stdout;
  const line = text
    .split('\n')
    .map((part) => (part.startsWith(prefix) ? part.slice(prefix.length) : part).trim())
    .find((part) => part !== '');
  return line ?? (output.code === 0 ? 'Done.' : 'It did not work.');
}

/**
 * The Connect sheet's Devices tab (C2, C3): every simulator, emulator, USB device and the Mac's browsers, with the base
 * URL each one uses, its CA trust state and an Install action. Nothing changes a device until its button is pressed.
 */
export function DevicesPanel({ backend, lan, networkOff = false, onSettings }: { backend: BackendStatus; lan: string | null; networkOff?: boolean; onSettings?: () => void }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const desktop = api.capabilities.trustLocalDevices;
  const https = backend.scheme !== 'http';
  const [result, setResult] = useState<{ device: string; ok: boolean; text: string } | null>(null);
  const [confirmMac, setConfirmMac] = useState(false);
  const devices = useQuery({
    queryKey: DEVICES_KEY,
    queryFn: () => api.listDevices(),
    enabled: desktop,
  });

  const running = backend.state === 'running';
  // Phones and other computers that called this backend over Wi-Fi lately (T17.F1). The engine keeps them while it runs.
  const network = useQuery({
    queryKey: networkDevicesKey(backend.path),
    queryFn: () => adminGet<NetworkDeviceList>(api, backend.path, '/devices/network'),
    enabled: desktop && running,
    refetchInterval: 15_000,
  });
  const onNetwork = running
    ? (network.data?.devices ?? []).map((device) => networkDeviceRow(device, new Date()))
    : [];

  const install = useMutation({
    mutationFn: async ({ action }: { device: string; action: CliAction }) =>
      api.engineCli(backend.path, action),
    onSuccess: async (output, { device }) => {
      setResult({ device, ok: output.code === 0, text: firstLine(output) });
      await queryClient.invalidateQueries({ queryKey: DEVICES_KEY });
    },
    onError: (error, { device }) => {
      setResult({ device, ok: false, text: errorMessage(error) });
    },
  });
  const settings = useMutation({
    mutationFn: async (serial: string) => api.openAndroidSecurity(serial),
    onSuccess: (_, serial) => {
      setResult({
        device: serial,
        ok: true,
        text: 'The security settings are open on the device. Install the CA from Download there.',
      });
    },
    onError: (error, serial) => {
      setResult({ device: serial, ok: false, text: errorMessage(error) });
    },
  });
  const busy = install.isPending || settings.isPending;
  const phoneCa =
    https && lan !== null && backend.port !== null && backend.state === 'running'
      ? `https://${lan}:${String(backend.port)}/__ca.pem`
      : null;

  if (!desktop)
    return (
      <div className="signal-devices-panel">
        <p className="signal-muted">
          Device discovery and installing the CA run in the desktop app, on the computer the devices
          are connected to.
        </p>
        <HelpLink page="devices">Learn more</HelpLink>
      </div>
    );

  const row = (device: Device) => {
    const url = deviceUrl(device, backend, lan);
    const step = https ? installStep(device) : null;
    const trust = TRUST[device.trust];
    return (
      <li key={device.id} aria-label={device.name}>
        <div className="signal-device-main">
          <strong>{device.name}</strong>
          <span className="signal-muted">
            {[KIND[device.kind], device.detail].filter(Boolean).join(' · ')}
          </span>
        </div>
        <div className="signal-device-url">
          {url === null ? (
            <span className="signal-muted">
              {backend.state === 'running'
                ? 'This Mac is not on a network.'
                : 'Start the backend to get its address.'}
            </span>
          ) : (
            <>
              <code>{url}</code>
              <CopyButton text={url} />
            </>
          )}
        </div>
        {https && (
          <div className="signal-device-trust">
            <StatusChip tone={trust.tone} icon={trust.icon} text={trust.text} />
            {device.trustNote && <p className="signal-muted">{device.trustNote}</p>}
            {step && device.trust !== 'trusted' && (
              <div className="signal-actions">
                <button
                  type="button"
                  disabled={busy || !devices.data?.hasCa}
                  aria-label={`${step.label.replace('…', '')} on ${device.name}`}
                  onClick={() => {
                    setResult(null);
                    if (step.action === null) setConfirmMac(true);
                    else install.mutate({ device: device.id, action: step.action });
                  }}
                >
                  {step.label}
                </button>
                {device.kind !== 'iosSimulator' && device.kind !== 'browsers' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setResult(null);
                      settings.mutate(device.id);
                    }}
                  >
                    Open security settings
                  </button>
                )}
              </div>
            )}
            {step && device.trust !== 'trusted' && <p className="signal-muted">{step.after}</p>}
            {result?.device === device.id && (
              <p className={result.ok ? 'ok' : 'error'} role={result.ok ? 'status' : 'alert'}>
                {result.text}
              </p>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="signal-devices-panel">
      <div className="signal-section-heading">
        <p className="signal-muted">
          {!https
            ? 'This backend uses plain HTTP, so devices need no certificate.'
            : devices.data === undefined
              ? 'Looking for devices…'
              : devices.data.hasCa
                ? trustSummary([...devices.data.devices, ...onNetwork])
                : 'There is no local CA yet. Create a certificate in Settings first.'}
        </p>
        <button
          type="button"
          disabled={devices.isFetching}
          onClick={() => {
            void devices.refetch();
            if (running) void network.refetch();
          }}
        >
          Refresh
        </button>
      </div>
      {devices.isError && <p role="alert">{errorMessage(devices.error)}</p>}
      {devices.data && (
        <>
          {devices.data.devices.length > 0 && (
            <ul className="signal-device-list" aria-label="Devices">
              {devices.data.devices.map(row)}
            </ul>
          )}
          {devices.data.problems.map((problem) => (
            <p key={problem} className="signal-muted">
              {problem}
            </p>
          ))}
        </>
      )}
      {onNetwork.length > 0 && (
        <ul className="signal-device-list" aria-label="Devices on your network">
          {onNetwork.map(row)}
        </ul>
      )}
      <section aria-labelledby="signal-phone-heading" className="signal-phone">
        <h3 id="signal-phone-heading">Phone or tablet on Wi-Fi</h3>
        {networkOff ? <NetworkOffNotice onSettings={onSettings} /> : (
        <p className="signal-muted">
          Once a phone on the same Wi-Fi calls this backend, it shows in the list for an hour.
        </p>
        )}
        {networkOff ? null : !https ? (
          <p className="signal-muted">
            Use the Phone on Wi-Fi address from Your app. It needs the same Wi-Fi network as this
            Mac.
          </p>
        ) : phoneCa === null ? (
          <p className="signal-muted">
            Start the backend on Wi-Fi to get a code a phone can scan for the CA.
          </p>
        ) : (
          <div className="signal-qr">
            <QrCode text={phoneCa} label="QR code to download the CA on a phone" />
            <div>
              <p>
                Scan to download the CA, then install it. A phone can't be checked from here, so its
                state stays unknown.
              </p>
              <ul className="signal-steps">
                <li>
                  <strong>iPhone and iPad:</strong> install the downloaded profile in Settings,
                  General, VPN &amp; Device Management, then turn on full trust in General, About,
                  Certificate Trust Settings.
                </li>
                <li>
                  <strong>Android:</strong> install it in the security settings as a CA certificate.
                  Only builds whose network security config trusts user CAs (usually debug builds)
                  accept it.
                </li>
              </ul>
              <CopyButton text={phoneCa} />
            </div>
          </div>
        )}
      </section>
      <HelpLink page="devices">Learn more</HelpLink>
      {confirmMac && (
        <ConfirmDialog
          title="Trust the CA on this Mac?"
          confirmLabel="Trust on this Mac"
          onCancel={() => {
            setConfirmMac(false);
          }}
          onConfirm={() => {
            setConfirmMac(false);
            install.mutate({ device: 'browsers', action: { kind: 'trustMac' } });
          }}
        >
          <p>
            This adds the local certificate authority to this Mac&apos;s trust stores, so browsers
            accept it. macOS asks for your password.
          </p>
          <p className="warning">
            Anyone with the authority&apos;s private key could then create certificates this Mac
            trusts. The key stays on this Mac.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
