import type { Problems, SettingsForm } from './draft';
import { SettingRow } from './parts';

type Update = (change: (form: SettingsForm) => SettingsForm) => void;

function NumberRow({ id, label, help, unit, value, problem, onChange }: { id: string; label: string; help: string; unit: string; value: string; problem: string | undefined; onChange: (value: string) => void }) {
  return (
    <SettingRow label={label} htmlFor={id} help={help}>
      <div className="settings-inline">
        <input id={id} className="settings-number" inputMode="numeric" value={value} aria-invalid={problem !== undefined} aria-describedby={`${id}-help`} onChange={(event) => { onChange(event.target.value); }} />
        <span className="settings-unit">{unit}</span>
      </div>
      {problem === undefined ? null : <p className="settings-problem">{problem}</p>}
    </SettingRow>
  );
}

/** The token lifetimes and the upload limit at the top of Sign-in and OAuth. The save bar writes them; the engine reloads them at once. */
export function SignInRows({ form, problems, update }: { form: SettingsForm; problems: Problems; update: Update }) {
  return (
    <div>
      <NumberRow id="settings-access" label="Access token lifetime" help="How long a token from a sign-in works before the app must refresh it." unit="minutes" value={form.accessMin} problem={problems.accessMin} onChange={(accessMin) => { update((f) => ({ ...f, accessMin })); }} />
      <NumberRow id="settings-refresh" label="Refresh token lifetime" help="How long the app can get new access tokens without signing in again." unit="days" value={form.refreshDays} problem={problems.refreshDays} onChange={(refreshDays) => { update((f) => ({ ...f, refreshDays })); }} />
      <NumberRow id="settings-upload" label="Largest upload" help="The biggest media file the backend accepts." unit="MB" value={form.maxMb} problem={problems.maxMb} onChange={(maxMb) => { update((f) => ({ ...f, maxMb })); }} />
    </div>
  );
}
