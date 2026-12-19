const KEY = 'mockyard.share.team-server';

/** The team server this person shares through, kept on this computer. Only its address: the token is never saved. */
export function readTeamServer(): string | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === null || value.trim() === '' ? null : value;
  } catch {
    return null;
  }
}

export function saveTeamServer(address: string | null): void {
  try {
    if (address === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, address);
  } catch {
    // Without storage the team option is offered again next time; nothing else is lost.
  }
}

/** The install line for the sharing program, by platform: a command on macOS, only the download page elsewhere. */
export const CLOUDFLARED_COMMAND = 'brew install cloudflared';
export const CLOUDFLARED_DOWNLOADS = 'https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/';
export const installCommand = (): string | null => {
  const os = typeof document === 'undefined' ? undefined : document.documentElement.dataset.os;
  return os === 'windows' || os === 'linux' ? null : CLOUDFLARED_COMMAND;
};
