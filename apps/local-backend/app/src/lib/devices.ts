import type { BackendStatus, CliAction, Device, DeviceKind, DeviceTrust } from '../api/types';

/** The query both Home and the Connect sheet read, so an install in one refreshes the other. */
export const DEVICES_KEY = ['devices'] as const;

/** Each trust state as words, a tone and a shape, so it never depends on colour alone. */
export const TRUST: Record<
  DeviceTrust,
  { text: string; tone: 'ok' | 'warn' | 'bad' | 'neutral'; icon: string }
> = {
  trusted: { text: 'Trusted', tone: 'ok', icon: '✓' },
  installedNotTrusted: { text: 'Installed, not trusted', tone: 'warn', icon: '!' },
  notInstalled: { text: 'Not installed', tone: 'bad', icon: '✕' },
  unknown: { text: 'Unknown', tone: 'neutral', icon: '?' },
};

export const KIND: Record<DeviceKind, string> = {
  iosSimulator: 'iOS simulator',
  androidEmulator: 'Android emulator',
  androidDevice: 'Android device',
  browsers: 'Browsers',
};

/** The base URL a device uses for this backend, or `null` when the backend is stopped or the network address is unknown. */
export function deviceUrl(
  device: Pick<Device, 'host'>,
  backend: Pick<BackendStatus, 'scheme' | 'port'>,
  lan: string | null,
): string | null {
  const host = device.host ?? lan;
  if (host === null || backend.scheme === null || backend.port === null) return null;
  return `${backend.scheme}://${host}:${String(backend.port)}`;
}

/** One line for Home and the Devices tab: how many devices accept the local CA. */
export function trustSummary(devices: readonly Device[]): string {
  if (devices.length === 0) return 'No devices found.';
  const trusted = devices.filter((device) => device.trust === 'trusted').length;
  if (trusted === devices.length)
    return devices.length === 1
      ? 'The device trusts HTTPS.'
      : `All ${String(devices.length)} devices trust HTTPS.`;
  return `${String(trusted)} of ${String(devices.length)} devices trust HTTPS.`;
}

/** What Install does on a device, and the manual step that is left after it (T17.F2, "honest next steps"). */
export interface InstallStep {
  label: string;
  /** `null` for the Mac, which asks for confirmation first. */
  action: CliAction | null;
  after: string;
}

export function installStep(device: Device): InstallStep | null {
  if (!device.ready) return null;
  switch (device.kind) {
    case 'iosSimulator':
      return {
        label: 'Install CA',
        action: { kind: 'trustIos', device: device.id },
        after: 'Restart your app on the simulator so it picks up the CA.',
      };
    case 'androidEmulator':
    case 'androidDevice':
      return {
        label: 'Copy CA to device',
        action: { kind: 'pushAndroid', serial: device.id },
        after:
          'This copies the CA to Download. Then open the security settings and install it as a CA certificate. Only builds whose network security config trusts user CAs (usually debug builds) accept it.',
      };
    case 'browsers':
      return {
        label: 'Trust on this Mac…',
        action: null,
        after:
          'Restart your browser if it was open. Firefox keeps its own list unless it is set to use the system’s.',
      };
  }
}
