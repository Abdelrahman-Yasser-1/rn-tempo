import { useRef } from 'react';

import type { BackendStatus, NetworkPresetName } from '../api/types';
import { useAdminQuery } from '../hooks/lb';
import { blankLatency, blankNetwork, PRESETS, type LatencyForm } from '../lib/network';

import type { Problems, SettingsForm } from './draft';
import { SettingRow, Switch } from './parts';
import { presetLabel, simulatedFrom, simulationOf, simulationOff, type CountedBy, type SessionMode, type SimulateForm } from './simulate';
import { Radio } from '../ui/controls';

type Update = (change: (form: SettingsForm) => SettingsForm) => void;
type Choice = NetworkPresetName | 'offline';

const CHOICES: readonly Choice[] = ['instant', 'wifi', '4g', '3g-slow', 'timeout', 'offline', 'custom'];
const OFFLINE_DETAIL = 'Closes every connection at once, as if there were no network.';

/** The text field of a number with its unit, named by `label`. */
function Amount({ label, unit, value, invalid, onChange }: { label: string; unit: string; value: string; invalid: boolean; onChange: (value: string) => void }) {
  return (
    <label className="settings-inline">
      <input className="settings-number" inputMode="numeric" aria-label={label} aria-invalid={invalid} value={value} onChange={(event) => { onChange(event.target.value); }} />
      <span className="settings-unit">{unit}</span>
    </label>
  );
}

/**
 * Simulate (S3): whether anything is simulated, the network preset, the default delay, the faults, test mode and the
 * session mode. Every change goes to the page's draft and the save bar writes it. While anything is simulated, a notice
 * shows on every place of the backend (`yard/SimulationNotice`).
 */
export function SimulateSection({ backend, form, problems, update }: { backend: BackendStatus; form: SettingsForm; problems: Problems; update: Update }) {
  const sim = form.simulate;
  const set = (change: (value: SimulateForm) => SimulateForm) => {
    update((f) => ({ ...f, simulate: change(f.simulate) }));
  };
  const parts = simulationOf(simulatedFrom(sim));
  const on = parts.length > 0;
  /** What was simulated before the switch turned it off, so turning it on again brings it back. */
  const before = useRef<SimulateForm | null>(null);
  const stats = useAdminQuery<{ faults?: Record<string, number> }>(backend.path, '/stats', { refetchInterval: 3000 });
  const counts = stats.data?.faults;
  const choice: Choice = sim.offline ? 'offline' : sim.network.preset === 'inherit' ? 'instant' : sim.network.preset;
  const detail = choice === 'offline' ? OFFLINE_DETAIL : PRESETS.find((preset) => preset.value === choice)?.detail;
  const pick = (next: Choice) => {
    set((s) => ({ ...s, offline: next === 'offline', network: blankNetwork(next === 'offline' ? 'instant' : next) }));
  };
  const toggle = (next: boolean) => {
    if (!next) {
      before.current = sim;
      set(simulationOff);
      return;
    }
    const kept = before.current;
    set((s) => (kept === null ? { ...s, network: blankNetwork('3g-slow') } : { ...kept, testMode: s.testMode, session: s.session }));
  };
  const setDelay = (latency: LatencyForm) => {
    set((s) => ({ ...s, latency }));
  };

  return (
    <>
      <SettingRow label="Simulation" htmlFor="settings-simulation" help={on ? `${parts.join(' · ')}. Turn it off here or from the bar on any screen.` : 'Off. Every request gets its normal response.'}>
        <Switch id="settings-simulation" checked={on} onChange={toggle} />
      </SettingRow>
      <SettingRow label="Network" help={detail}>
        <div className="settings-seg">
          {CHOICES.map((item) => (
            <label key={item}>
              <Radio name="settings-network" value={item} checked={choice === item} onChange={() => { pick(item); }} />
              <span>{item === 'offline' ? 'Offline' : presetLabel(item)}</span>
            </label>
          ))}
        </div>
        {choice === 'custom' ? (
          <div className="settings-inline">
            <Amount label="Download speed" unit="kbps down" value={sim.network.down} invalid={problems.network !== undefined} onChange={(down) => { set((s) => ({ ...s, network: { ...s.network, down } })); }} />
            <Amount label="Upload speed" unit="kbps up" value={sim.network.up} invalid={problems.network !== undefined} onChange={(up) => { set((s) => ({ ...s, network: { ...s.network, up } })); }} />
          </div>
        ) : null}
        {choice === 'timeout' || choice === 'custom' ? (
          <Amount label="Time out after" unit={choice === 'timeout' ? 'ms (30000 if empty)' : 'ms, optional'} value={sim.network.timeout} invalid={problems.network !== undefined} onChange={(timeout) => { set((s) => ({ ...s, network: { ...s.network, timeout } })); }} />
        ) : null}
        {problems.network === undefined ? null : <p className="settings-problem">{problems.network}</p>}
      </SettingRow>
      <SettingRow label="Delay" htmlFor="settings-delay" help="Added before each response. An endpoint can set its own, and a scenario's delay wins over both.">
        <div className="settings-inline">
          <select id="settings-delay" value={sim.latency.mode} aria-describedby="settings-delay-help" onChange={(event) => { setDelay({ ...blankLatency(event.target.value as LatencyForm['mode']), fixed: sim.latency.fixed, min: sim.latency.min, max: sim.latency.max }); }}>
            <option value="none">No delay</option>
            <option value="fixed">A fixed time</option>
            <option value="range">A random time in a range</option>
          </select>
          {sim.latency.mode === 'fixed' ? <Amount label="Delay in milliseconds" unit="ms" value={sim.latency.fixed} invalid={problems.delay !== undefined} onChange={(fixed) => { setDelay({ ...sim.latency, fixed }); }} /> : null}
          {sim.latency.mode === 'range' ? (
            <>
              <Amount label="Shortest delay" unit="ms to" value={sim.latency.min} invalid={problems.delay !== undefined} onChange={(min) => { setDelay({ ...sim.latency, min }); }} />
              <Amount label="Longest delay" unit="ms" value={sim.latency.max} invalid={problems.delay !== undefined} onChange={(max) => { setDelay({ ...sim.latency, max }); }} />
            </>
          ) : null}
        </div>
        {problems.delay === undefined ? null : <p className="settings-problem">{problems.delay}</p>}
      </SettingRow>
      <SettingRow label="Faults" help="Chosen at random per request; the same request number always gets the same choice. An endpoint can set its own.">
        <div className="settings-inline">
          <Amount label="Server errors" unit="% fail with status" value={sim.failRate} invalid={problems.failRate !== undefined} onChange={(failRate) => { set((s) => ({ ...s, failRate })); }} />
          <input className="settings-number" inputMode="numeric" aria-label="Status of a server error" aria-invalid={problems.failStatus !== undefined} value={sim.failStatus} onChange={(event) => { set((s) => ({ ...s, failStatus: event.target.value })); }} />
        </div>
        <Amount label="Dropped connections" unit="% of connections dropped mid-response" value={sim.dropRate} invalid={problems.dropRate !== undefined} onChange={(dropRate) => { set((s) => ({ ...s, dropRate })); }} />
        {[problems.failRate, problems.failStatus, problems.dropRate].filter((text) => text !== undefined).slice(0, 1).map((text) => (
          <p key={text} className="settings-problem">
            {text}
          </p>
        ))}
        {counts === undefined ? null : (
          <p className="settings-note" aria-label="Fault counts">
            Since {backend.name} started: {counts.rateLimited ?? 0} rate limited, {counts.failed ?? 0} failed, {counts.dropped ?? 0} dropped, {counts.offline ?? 0} refused offline.
          </p>
        )}
      </SettingRow>
      <SettingRow label="Rate limit" htmlFor="settings-rate-limit" help="More requests than this answer 429 with Retry-After.">
        <Switch id="settings-rate-limit" checked={sim.limit.on} onChange={(limitOn) => { set((s) => ({ ...s, limit: { ...s.limit, on: limitOn } })); }} />
        {sim.limit.on ? (
          <div className="settings-inline">
            <Amount label="Requests allowed" unit="requests in" value={sim.limit.requests} invalid={problems.limit !== undefined} onChange={(requests) => { set((s) => ({ ...s, limit: { ...s.limit, requests } })); }} />
            <Amount label="Seconds counted" unit="seconds, per" value={sim.limit.perSeconds} invalid={problems.limit !== undefined} onChange={(perSeconds) => { set((s) => ({ ...s, limit: { ...s.limit, perSeconds } })); }} />
            <select aria-label="Counted by" value={sim.limit.key} onChange={(event) => { set((s) => ({ ...s, limit: { ...s.limit, key: event.target.value as CountedBy } })); }}>
              <option value="ip">client address</option>
              <option value="user">signed-in user</option>
              <option value="global">everybody together</option>
            </select>
          </div>
        ) : null}
        {problems.limit === undefined ? null : <p className="settings-problem">{problems.limit}</p>}
      </SettingRow>
      <SettingRow label="Test mode" htmlFor="settings-test-mode" help="No delays, speed limits, timeouts or faults, a fixed clock and seeded random values, so automated tests are fast and repeat. A request can still ask for its delays or faults with the headers under Automated tests.">
        <Switch id="settings-test-mode" checked={sim.testMode} onChange={(testMode) => { set((s) => ({ ...s, testMode })); }} />
      </SettingRow>
      <SettingRow label="Session mode" htmlFor="settings-session" help="How the app stays signed in after a sign-in.">
        <select id="settings-session" value={sim.session} aria-describedby="settings-session-help" onChange={(event) => { set((s) => ({ ...s, session: event.target.value as SessionMode })); }}>
          <option value="bearer">Bearer tokens (default)</option>
          <option value="cookie">HttpOnly session cookie</option>
          <option value="both">Both</option>
        </select>
        {sim.session === 'bearer' ? null : <p className="settings-note">Cookie sessions use SameSite=Lax. A browser page sends the CSRF token from the sign-in in the x-tempo-csrf header, or comes from an allowed origin.</p>}
      </SettingRow>
    </>
  );
}
