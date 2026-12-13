import { useState } from 'react';

import type { RunnerSendSettings } from '../api/admin-api.gen';

export const DEFAULT_TIMEOUT_MS = 30_000;
export const MAX_TIMEOUT_MS = 300_000;

/** The settings with the defaults left out, or undefined when every setting is its default. */
export function cleanSettings(settings: RunnerSendSettings): RunnerSendSettings | undefined {
  const out: RunnerSendSettings = {};
  if (settings.followRedirects === false) out.followRedirects = false;
  if (settings.insecureTls === true) out.insecureTls = true;
  if (settings.cookies === false) out.cookies = false;
  if (settings.timeoutMs !== undefined && settings.timeoutMs !== DEFAULT_TIMEOUT_MS)
    out.timeoutMs = settings.timeoutMs;
  return Object.keys(out).length === 0 ? undefined : out;
}

/** How many settings differ from their defaults, for the count beside Settings. */
export const changedSettings = (settings: RunnerSendSettings | undefined): number =>
  Object.keys(cleanSettings(settings ?? {}) ?? {}).length;

/** Why a typed timeout can't be used, or null. Seconds, as the field takes them. */
export function timeoutProblem(seconds: string): string | null {
  if (seconds.trim() === '') return null;
  const value = Number(seconds);
  if (!Number.isFinite(value) || value <= 0) return 'Give a number of seconds above 0.';
  if (value * 1000 > MAX_TIMEOUT_MS)
    return `The engine waits at most ${String(MAX_TIMEOUT_MS / 1000)} seconds.`;
  return null;
}

export type SettingsSectionProps = Readonly<{
  settings: RunnerSendSettings | undefined;
  onChange: (settings: RunnerSendSettings | undefined) => void;
}>;

/** Settings (R1, T17.E2): redirects, the timeout, self-signed certificates and cookies, saved with the request. */
export function SettingsSection({ settings, onChange }: SettingsSectionProps) {
  const current = settings ?? {};
  const [seconds, setSeconds] = useState(() =>
    current.timeoutMs === undefined ? '' : String(current.timeoutMs / 1000),
  );
  const problem = timeoutProblem(seconds);
  const set = (change: Partial<RunnerSendSettings>) => {
    onChange(cleanSettings({ ...current, ...change }));
  };
  return (
    <div className="runner-auth runner-settings">
      <div className="runner-auth-fields">
        <label className="runner-inline">
          <input
            type="checkbox"
            checked={current.followRedirects !== false}
            onChange={(event) => {
              set({ followRedirects: event.target.checked });
            }}
          />
          Follow redirects (up to 10)
        </label>
        <label>
          Timeout in seconds
          <input
            inputMode="decimal"
            placeholder={String(DEFAULT_TIMEOUT_MS / 1000)}
            value={seconds}
            onChange={(event) => {
              const text = event.target.value;
              setSeconds(text);
              if (text.trim() === '') {
                const next = { ...current };
                delete next.timeoutMs;
                onChange(cleanSettings(next));
              } else if (timeoutProblem(text) === null)
                set({ timeoutMs: Math.round(Number(text) * 1000) });
            }}
          />
        </label>
        {problem !== null && (
          <p className="runner-problem" role="alert">
            {problem}
          </p>
        )}
        <label className="runner-inline">
          <input
            type="checkbox"
            checked={current.insecureTls === true}
            onChange={(event) => {
              set({ insecureTls: event.target.checked });
            }}
          />
          Accept any TLS certificate
        </label>
        <label className="runner-inline">
          <input
            type="checkbox"
            checked={current.cookies !== false}
            onChange={(event) => {
              set({ cookies: event.target.checked });
            }}
          />
          Send and keep cookies
        </label>
      </div>
      <aside className="runner-aside" aria-label="About settings">
        <h3 className="runner-section">Saved with the request</h3>
        <p className="runner-muted">
          The timeout covers the whole exchange, redirects included. Leave it empty for{' '}
          {DEFAULT_TIMEOUT_MS / 1000} seconds.
        </p>
        <p className="runner-muted">
          Accept any certificate only for a local server with a self-signed one. A team server
          ignores it.
        </p>
        <p className="runner-muted">
          With cookies on, the cookies servers set are kept in the jar and sent back to the
          addresses they match. The response’s Cookies view shows the jar.
        </p>
      </aside>
    </div>
  );
}
