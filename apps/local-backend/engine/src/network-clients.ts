import { networkInterfaces } from 'node:os';

import type { NetworkDevice, NetworkPlatform } from './shared/admin-api.ts';

/** How long a device stays on the list after its last request. */
export const NETWORK_WINDOW_MINUTES = 60;
/** The most devices kept; the one heard from longest ago goes first. */
export const MAX_NETWORK_DEVICES = 50;
/** The longest User-Agent text read, and the longest app name shown. */
const MAX_AGENT_CHARS = 512;
const MAX_NAME_CHARS = 40;

interface Seen {
  address: string;
  name: string;
  platform: NetworkPlatform;
  detail: string | null;
  firstSeen: number;
  lastSeen: number;
  requests: number;
}

/** What a User-Agent says about the device that sent it. Nothing here is trusted: it is only a label. */
export interface Described {
  name: string;
  platform: NetworkPlatform;
  detail: string | null;
}

/** Drops control characters and cuts a header value, so a label never carries more than a short line. */
function clean(text: string, max: number): string {
  // eslint-disable-next-line no-control-regex -- control characters are what this strips
  return text.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);
}

/** The address without an IPv4-mapped prefix (`::ffff:192.168.1.20` is `192.168.1.20`) or an IPv6 zone. */
export function plainAddress(address: string): string {
  const lower = address.toLowerCase().split('%')[0] ?? '';
  return lower.startsWith('::ffff:') && lower.includes('.') ? lower.slice(7) : lower;
}

/**
 * Whether an address belongs to the local network: private IPv4 (10/8, 172.16/12, 192.168/16), IPv4 link-local
 * (169.254/16), IPv6 unique local (fc00::/7) and IPv6 link-local (fe80::/10). Loopback and public addresses are not.
 */
export function isLanAddress(address: string): boolean {
  const plain = plainAddress(address);
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(plain);
  if (v4 !== null) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  if (!plain.includes(':')) return false;
  const first = Number.parseInt(plain.split(':')[0] ?? '', 16);
  if (Number.isNaN(first)) return false;
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80;
}

/** The addresses of this computer's own network interfaces, so its own calls over Wi-Fi are not listed as a device. */
export function ownAddresses(): Set<string> {
  const own = new Set<string>();
  for (const list of Object.values(networkInterfaces())) {
    for (const entry of list ?? []) own.add(plainAddress(entry.address));
  }
  return own;
}

/** Reads a device's kind and system from its User-Agent: a phone's browser, an app's HTTP client, or a computer. */
export function describeAgent(header: string | undefined): Described {
  const agent = header === undefined ? '' : clean(header, MAX_AGENT_CHARS);
  if (agent === '') return { name: 'Device', platform: 'other', detail: null };
  const apple = /\b(iPhone|iPad|iPod)\b/.exec(agent);
  if (apple !== null) {
    const version = /\bOS (\d+)[_.](\d+)/.exec(agent);
    return { name: apple[1] ?? 'iPhone', platform: 'ios', detail: version === null ? null : `iOS ${version[1] ?? ''}.${version[2] ?? ''}` };
  }
  const android = /\bAndroid (\d+(?:\.\d+)?)/.exec(agent);
  if (android !== null) {
    const model = /\bAndroid [\d.]+; ([^;)]+?)(?: Build\/|\))/.exec(agent)?.[1]?.trim();
    const named = model !== undefined && model !== '' && model !== 'K' && !/^(?:U|wv|Mobile)$/.test(model);
    return { name: named ? clean(model, MAX_NAME_CHARS) : 'Android device', platform: 'android', detail: `Android ${android[1] ?? ''}` };
  }
  // An app's own HTTP client: React Native and native Android send OkHttp's, iOS apps CFNetwork's, Flutter Dart's.
  if (/^okhttp\//i.test(agent)) return { name: 'Android device', platform: 'android', detail: 'App (OkHttp)' };
  if (/\bCFNetwork\//.test(agent) && /\bDarwin\//.test(agent)) {
    const app = /^([^/\s]+)\//.exec(agent)?.[1];
    return { name: 'Apple device', platform: 'ios', detail: app === undefined ? 'App' : `App: ${clean(decodeSafe(app), MAX_NAME_CHARS)}` };
  }
  if (/^Dart\//.test(agent)) return { name: 'Device', platform: 'other', detail: 'Flutter app' };
  if (/\bMacintosh\b/.test(agent)) return { name: 'Mac', platform: 'other', detail: 'Browser' };
  if (/\bWindows NT\b/.test(agent)) return { name: 'Windows computer', platform: 'other', detail: 'Browser' };
  if (/\bLinux\b/.test(agent) && /\bMozilla\//.test(agent)) return { name: 'Linux computer', platform: 'other', detail: 'Browser' };
  const product = /^([^\s(]+)/.exec(agent)?.[1];
  return { name: 'Device', platform: 'other', detail: product === undefined ? null : clean(product, MAX_NAME_CHARS) };
}

function decodeSafe(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

const GENERIC = new Set(['Device', 'Apple device', 'Android device']);
/** How much a description says: the system counts most, then a real model name over a generic one. */
const score = (described: Described): number => (described.platform === 'other' ? 0 : 2) + (GENERIC.has(described.name) ? 0 : 1);

/**
 * The devices that sent this backend requests over the local network lately (T17.F1): phones on the same Wi-Fi,
 * and other computers. Only a local engine keeps them; loopback calls, this computer's own addresses and public
 * addresses are left out. Kept in memory only, keyed by address.
 */
export class NetworkClients {
  private readonly seen = new Map<string, Seen>();
  private readonly own: () => Set<string>;

  constructor(own: () => Set<string> = ownAddresses) {
    this.own = own;
  }

  /** Notes one request from `address`. Returns whether it counted as a device on the network. */
  see(address: string | undefined, userAgent: string | string[] | undefined, now: Date): boolean {
    if (address === undefined || !isLanAddress(address)) return false;
    const plain = plainAddress(address);
    if (this.own().has(plain)) return false;
    const described = describeAgent(Array.isArray(userAgent) ? userAgent[0] : userAgent);
    const at = now.getTime();
    const kept = this.seen.get(plain);
    if (kept === undefined) {
      this.seen.set(plain, { address: plain, ...described, firstSeen: at, lastSeen: at, requests: 1 });
      this.trim(at);
      return true;
    }
    kept.lastSeen = at;
    kept.requests += 1;
    // The latest description wins unless it says less: a phone's browser names it better than its app's HTTP client.
    if (score(described) >= score(kept)) Object.assign(kept, described);
    // Most recent last, so the oldest is the first one dropped.
    this.seen.delete(plain);
    this.seen.set(plain, kept);
    return true;
  }

  /** The devices heard from within the window, the most recent first. */
  list(now: Date): NetworkDevice[] {
    this.trim(now.getTime());
    return [...this.seen.values()]
      .sort((a, b) => b.lastSeen - a.lastSeen)
      .map((device) => ({
        address: device.address,
        name: device.name,
        platform: device.platform,
        detail: device.detail,
        firstSeen: new Date(device.firstSeen).toISOString(),
        lastSeen: new Date(device.lastSeen).toISOString(),
        requests: device.requests,
      }));
  }

  private trim(at: number): void {
    const oldest = at - NETWORK_WINDOW_MINUTES * 60_000;
    for (const [key, device] of this.seen) if (device.lastSeen < oldest) this.seen.delete(key);
    while (this.seen.size > MAX_NETWORK_DEVICES) {
      const first = this.seen.keys().next().value;
      if (first === undefined) break;
      this.seen.delete(first);
    }
  }
}
