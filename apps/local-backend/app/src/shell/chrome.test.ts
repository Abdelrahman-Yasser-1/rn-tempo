import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { applyChrome, detectChrome } from './chrome';

type WindowConfig = Record<string, unknown> & { label: string };
const tauriDir = join(import.meta.dirname, '../../src-tauri');
const config = (file: string) =>
  JSON.parse(readFileSync(join(tauriDir, file), 'utf8')) as {
    app: { windows: WindowConfig[]; macOSPrivateApi?: boolean };
  };
const shared = config('tauri.conf.json');
const macos = config('tauri.macos.conf.json');
const main = (file: typeof shared) => file.app.windows.find((w) => w.label === 'main');

describe('detectChrome', () => {
  it.each([
    ['MacIntel', '', 'macos'],
    ['Win32', '', 'windows'],
    ['Linux x86_64', '', 'linux'],
    ['', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15', 'macos'],
    ['', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Edg/131.0', 'windows'],
    ['', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15', 'linux'],
  ] as const)('reads %j / %j as the %s chrome', (platform, userAgent, chrome) => {
    expect(detectChrome('production', platform, userAgent)).toBe(chrome);
  });

  it('gives the web build no window chrome on any OS', () => {
    expect(detectChrome('web', 'MacIntel', '')).toBe('web');
  });
});

describe('applyChrome', () => {
  afterEach(() => {
    delete document.documentElement.dataset.platform;
    delete document.documentElement.dataset.os;
  });

  it.each(['macos', 'windows', 'linux'] as const)('marks the %s desktop window', (chrome) => {
    applyChrome(document.documentElement, chrome);
    expect(document.documentElement).toHaveAttribute('data-platform', 'desktop');
    expect(document.documentElement).toHaveAttribute('data-os', chrome);
  });

  it('marks the web build with no OS', () => {
    document.documentElement.dataset.os = 'macos';
    applyChrome(document.documentElement, 'web');
    expect(document.documentElement).toHaveAttribute('data-platform', 'web');
    expect(document.documentElement).not.toHaveAttribute('data-os');
  });
});

describe('the window contract (T17.C13)', () => {
  it('keeps the window opaque, with no window effect and no private API, on every OS', () => {
    for (const file of [shared, macos]) {
      expect(file.app.macOSPrivateApi).not.toBe(true);
      for (const window of file.app.windows) {
        expect(window).not.toHaveProperty('transparent');
        expect(window).not.toHaveProperty('windowEffects');
      }
    }
  });

  it('gives Windows and Linux the system title bar and window buttons', () => {
    const window = main(shared);
    expect(window).toMatchObject({ decorations: true, minWidth: 800, minHeight: 600 });
    expect(window).not.toHaveProperty('titleBarStyle');
    expect(window).not.toHaveProperty('trafficLightPosition');
  });

  it('gives macOS the same window with only the overlay title bar added', () => {
    const window = main(macos);
    expect(window).toBeDefined();
    const { titleBarStyle, hiddenTitle, trafficLightPosition, ...rest } = window ?? { label: '' };
    expect({ titleBarStyle, hiddenTitle, trafficLightPosition }).toEqual({
      titleBarStyle: 'Overlay',
      hiddenTitle: true,
      trafficLightPosition: { x: 18, y: 20 },
    });
    // A platform file replaces the windows array whole, so it must repeat every shared field.
    expect(rest).toEqual(main(shared));
    expect(Object.keys(macos)).toEqual(['$schema', 'app']);
    expect(Object.keys(macos.app)).toEqual(['windows']);
  });
});
