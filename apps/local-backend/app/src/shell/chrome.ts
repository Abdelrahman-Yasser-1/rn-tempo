/**
 * The window chrome the shell draws around (amendment 64, T17.C13). The window is opaque on every OS; only the
 * title bar differs: macOS overlays its traffic lights on the sidebar strip, Windows and Linux keep the system's own
 * title bar and window buttons, and the web build has no window at all.
 */
export type Chrome = 'macos' | 'windows' | 'linux' | 'web';

/** Reads the OS from the webview's platform string (`MacIntel`, `Win32`, `Linux x86_64`), or its user agent when empty. */
export function detectChrome(mode: string, platform: string, userAgent: string): Chrome {
  if (mode === 'web') return 'web';
  const os = platform || userAgent;
  if (/Mac/.test(os)) return 'macos';
  if (/Win/.test(os)) return 'windows';
  return 'linux';
}

/** Sets the attributes the stylesheet keys on: `data-platform` (web or desktop) and `data-os` (the chrome's OS). */
export function applyChrome(root: HTMLElement, chrome: Chrome): void {
  root.dataset.platform = chrome === 'web' ? 'web' : 'desktop';
  if (chrome === 'web') delete root.dataset.os;
  else root.dataset.os = chrome;
}
