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

/**
 * The request headers automated tests use (S6). Their `x-tempo-` names are frozen until the product name is final
 * (T17.K0). Test mode for the whole backend is switched in Simulate.
 */
export function TestsSection({ onSimulate }: { onSimulate: () => void }) {
  return (
    <div>
      <SettingRow label="Headers for tests" help="Send these with a request from a UI test or a CI run. They change that request only.">
        <dl className="settings-headers">
          <dt>x-tempo-test-mode: 1</dt>
          <dd>No delays, speed limits or timeouts, a fixed clock and seeded random values.</dd>
          <dt>x-tempo-test-delays: 1</dt>
          <dd>With test mode, keeps the configured delays.</dd>
          <dt>x-tempo-test-faults: 1</dt>
          <dd>With test mode, keeps the faults and limits.</dd>
          <dt>x-tempo-scenario: name</dt>
          <dd>Responds with that scenario of the endpoint.</dd>
        </dl>
      </SettingRow>
      <SettingRow label="Test mode for every request" help="The same as sending x-tempo-test-mode with each request.">
        <div>
          <button type="button" onClick={onSimulate}>
            Open Simulate
          </button>
        </div>
      </SettingRow>
    </div>
  );
}
