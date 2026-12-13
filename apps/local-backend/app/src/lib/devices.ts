import type {
  BackendStatus,
  CliAction,
  Device,
  DeviceKind,
  DeviceTrust,
  NetworkDevice,
} from '../api/types';

/** The query both Home and the Connect sheet read, so an install in one refreshes the other. */
export const DEVICES_KEY = ['devices'] as const;

/** The query for the devices a running backend heard from over the network (T17.F1). */
export const networkDevicesKey = (backend: string) => ['network-devices', backend] as const;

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
  networkDevice: 'On your network',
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
    case 'networkDevice':
      // A phone on Wi-Fi gets the CA from the QR code under the list.
      return null;
  }
}

/** How long ago a time was, in words: `just now`, `4 min ago`, `2 h ago`. */
export function seenAgo(at: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(at)) / 60_000);
  if (Number.isNaN(minutes) || minutes < 1) return 'just now';
  if (minutes < 60) return `${String(minutes)} min ago`;
  return `${String(Math.floor(minutes / 60))} h ago`;
}

/**
 * A device the backend heard from over the network, as a row of the Devices list. It reaches this computer on its
 * network address, and its trust can't be read from here, so it stays Unknown with the QR code as the way to install.
 */
export function networkDeviceRow(device: NetworkDevice, now: Date): Device {
  const requests = device.requests === 1 ? '1 request' : `${String(device.requests)} requests`;
  return {
    id: `lan:${device.address}`,
    kind: 'networkDevice',
    name: device.name,
    detail: [device.detail, device.address, `${requests}, last ${seenAgo(device.lastSeen, now)}`]
      .filter(Boolean)
      .join(' · '),
    host: null,
    trust: 'unknown',
    trustNote: 'It can’t be checked from here. On a phone, scan the CA code below to install it.',
    ready: true,
  };
}
