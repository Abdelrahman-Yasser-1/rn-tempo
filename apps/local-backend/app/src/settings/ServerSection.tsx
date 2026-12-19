import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useApi } from '../api/context';
import type { BackendStatus, CertInfo } from '../api/types';
import { StatusChip } from '../components';
import { keys } from '../hooks/lb';
import { errorMessage } from '../lib/errors';
import { Hint } from '../ui/bits';

import { AccessKeyRow } from './AccessKey';
import { CertificateRows } from './Certificate';
import { checkOrigin, ORIGIN, whole, type CorsCheck, type Problems, type SettingsForm } from './draft';
import { SettingRow, Switch } from './parts';
import { Checkbox } from '../ui/controls';

/** The engine says a port is taken when the backend could not start on it; it can't say which program holds it. */
export const portTaken = (backend: BackendStatus): boolean => backend.state === 'error' && /already in use/i.test(backend.error ?? '');

type Update = (change: (form: SettingsForm) => SettingsForm) => void;

/**
 * Server and HTTPS (S2): the port, HTTPS with its certificate and trust state, public API access on a team server, and
 * CORS with a quick check. Changes go to the page's draft; the save bar writes them.
 */
export function ServerSection({ backend, form, base, problems, update, certs }: { backend: BackendStatus; form: SettingsForm; base: SettingsForm; problems: Problems; update: Update; certs: CertInfo | undefined }) {
  const api = useApi();
  const running = backend.state === 'running';
  const portChanged = form.port.trim() !== base.port;
  const runningElsewhere = running && backend.port !== null && String(backend.port) !== base.port;
  const corsOn = form.cors.on;
  const noCert = certs !== undefined && !certs.hasCert;
  const team = api.team !== null;
  return (
    <>
      <SettingRow label="Port" htmlFor="settings-port" help={`Changing it restarts ${backend.name}.`}>
        <div className="settings-inline">
          <input id="settings-port" className="settings-number" inputMode="numeric" value={form.port} aria-invalid={problems.port !== undefined} aria-describedby="settings-port-help" onChange={(event) => { update((f) => ({ ...f, port: event.target.value })); }} />
          {running && !portChanged && !runningElsewhere ? <StatusChip tone="ok" icon="●" text="Listening" /> : null}
        </div>
        {problems.port === undefined ? null : <p className="settings-problem">{problems.port}</p>}
        {runningElsewhere ? (
          <div className="settings-inline">
            <p className="settings-note warn">
              {backend.name} runs on port {backend.port} for now. The saved port is {base.port}.
            </p>
            <button type="button" onClick={() => { update((f) => ({ ...f, port: String(backend.port) })); }}>
              Keep port {backend.port}
            </button>
          </div>
        ) : null}
        {running && portChanged && problems.port === undefined ? <p className="settings-note">Saving restarts {backend.name} on port {form.port.trim()}.</p> : null}
      </SettingRow>
      {/* With no certificate the backend serves plain HTTP whatever was saved, so the switch says off (UX-5). */}
      <SettingRow label="HTTPS" htmlFor="settings-https" help={noCert ? 'Off until there is a certificate. Create one below.' : 'Uses the local certificate authority. Phones and simulators accept it only when they trust it.'}>
        <Switch id="settings-https" checked={form.https && !noCert} disabled={noCert} onChange={(https) => { update((f) => ({ ...f, https })); }} />
      </SettingRow>
      <CertificateRows backend={backend} certs={certs} https={form.https} onCreated={form.https ? undefined : () => { update((f) => ({ ...f, https: true })); }} />
      <SettingRow label="Listen on your network" htmlFor="settings-network" help={`Lets phones and other computers on your Wi-Fi reach this backend${certs?.lan ? ` at ${certs.lan}` : ''}. Off keeps it on this computer. A change restarts ${backend.name}.`}>
        <Switch id="settings-network" checked={form.listenOnNetwork} onChange={(listenOnNetwork) => { update((f) => ({ ...f, listenOnNetwork })); }} />
      </SettingRow>
      <SettingRow label="Public API access" htmlFor="settings-public" help={team ? "Open: anyone who can reach the server can call this backend's API. Key: every request needs an x-tempo-access-key header with a key of scope public, made under Team, API keys." : 'Open: anyone who can reach this backend can call its API. Key: every request needs the x-tempo-access-key header.'}>
        <select id="settings-public" value={form.publicAccess} aria-describedby="settings-public-help" onChange={(event) => { update((f) => ({ ...f, publicAccess: event.target.value === 'key' ? 'key' : 'open' })); }}>
          <option value="open">Open</option>
          <option value="key">{team ? 'Needs an access key' : 'Key'}</option>
        </select>
      </SettingRow>
      {team || form.publicAccess !== 'key' ? null : <AccessKeyRow backend={backend} saved={base.publicAccess === 'key'} />}
      <SettingRow label="CORS" htmlFor="settings-cors" help="Lets web apps on another origin call this backend from a browser. Off: browsers block those calls. Apps on phones and simulators don't need it.">
        <Switch id="settings-cors" checked={corsOn} onChange={(on) => { update((f) => ({ ...f, cors: { ...f.cors, on } })); }} />
      </SettingRow>
      {corsOn ? <CorsRows form={form} problems={problems} update={update} /> : null}
      {corsOn ? null : <CorsCheckRow form={form} />}
    </>
  );
}

function CorsRows({ form, problems, update }: { form: SettingsForm; problems: Problems; update: Update }) {
  const cors = form.cors;
  const setOrigins = (origins: string[]) => {
    update((f) => ({ ...f, cors: { ...f.cors, origins } }));
  };
  return (
    <>
      <SettingRow label="Allowed origins" help="A page's origin is its scheme, host and port, such as http://localhost:5173. It must match exactly.">
        <label className="settings-inline">
          <Checkbox checked={cors.any} onChange={(event) => { update((f) => ({ ...f, cors: { ...f.cors, any: event.target.checked } })); }} />
          Every origin
        </label>
        {cors.any ? null : (
          <>
            {cors.origins.map((origin, index) => (
              // Origins can repeat while typed and have no ids, so the position is the key; the inputs are controlled.
              <div key={index} className="settings-inline">
                <input className="settings-origin" value={origin} aria-label={`Origin ${String(index + 1)}`} aria-invalid={problems.origins !== undefined && !ORIGIN.test(origin.trim())} onChange={(event) => { setOrigins(cors.origins.map((item, at) => (at === index ? event.target.value : item))); }} />
                <button type="button" className="ghost" aria-label={`Remove ${origin.trim() === '' ? `origin ${String(index + 1)}` : origin.trim()}`} onClick={() => { setOrigins(cors.origins.filter((_item, at) => at !== index)); }}>
                  ✕
                </button>
              </div>
            ))}
            <div>
              <button type="button" onClick={() => { setOrigins([...cors.origins, '']); }}>
                Add origin
              </button>
            </div>
          </>
        )}
        {problems.origins === undefined ? null : <p className="settings-problem">{problems.origins}</p>}
      </SettingRow>
      <SettingRow label="Cookies" htmlFor="settings-cors-credentials" help="Lets a page send cookies and the Authorization header. Needs a list of origins.">
        <Switch id="settings-cors-credentials" checked={cors.credentials} onChange={(credentials) => { update((f) => ({ ...f, cors: { ...f.cors, credentials } })); }} />
      </SettingRow>
      <SettingRow label="Preflight cache" htmlFor="settings-cors-max-age" help="How long a browser may keep the result of a preflight request.">
        <div className="settings-inline">
          <input id="settings-cors-max-age" className="settings-number" inputMode="numeric" value={cors.maxAge} aria-invalid={problems.maxAge !== undefined} aria-describedby="settings-cors-max-age-help" onChange={(event) => { update((f) => ({ ...f, cors: { ...f.cors, maxAge: event.target.value } })); }} />
          <span className="settings-unit">seconds</span>
        </div>
        {problems.maxAge === undefined ? null : <p className="settings-problem">{problems.maxAge}</p>}
      </SettingRow>
      <CorsCheckRow form={form} />
    </>
  );
}

/** Paste an origin and see whether a browser call from it would pass, with the settings as they are on screen. */
function CorsCheckRow({ form }: { form: SettingsForm }) {
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<CorsCheck | null>(null);
  return (
    <SettingRow label="Check an origin" htmlFor="settings-cors-check" help="Uses the settings above, saved or not.">
      <form
        className="settings-inline"
        aria-label="Check an origin"
        onSubmit={(event) => {
          event.preventDefault();
          setResult(checkOrigin(form.cors, typed));
        }}
      >
        <input id="settings-cors-check" className="settings-origin" placeholder="https://app.example.com" value={typed} aria-describedby="settings-cors-check-help" onChange={(event) => { setTyped(event.target.value); setResult(null); }} />
        <button type="submit">Check</button>
        <Hint text="A browser sends the page's origin with each call to another origin, and refuses the response unless the backend allows that origin. Origins match exactly: http://localhost:3000 and http://localhost:5173 are different." />
      </form>
      {result === null ? null : (
        <p className={result.pass ? 'settings-note pass' : 'settings-note fail'} role="status">
          {result.text}
        </p>
      )}
    </SettingRow>
  );
}

/**
 * The port while the backend is not running: the admin API is down, so nothing can be saved, but it can start once on
 * another port. The port it then runs on can be kept from the running form.
 */
export function StoppedServer({ backend, canEdit }: { backend: BackendStatus; canEdit: boolean }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const start = useMutation({
    mutationFn: (value: number) => api.startBackend(backend.path, value),
    onSuccess: (status) => {
      queryClient.setQueryData<BackendStatus[]>(keys.backends, (previous) => previous?.map((item) => (item.path === status.path ? status : item)));
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.backends });
    },
  });
  const taken = portTaken(backend);
  const [port, setPort] = useState(String(backend.suggestedPort ?? (backend.configuredPort ?? 8443) + (taken ? 1 : 0)));
  const value = whole(port, 1, 65_535);
  return (
    <SettingRow label="Port" htmlFor="settings-start-port" help={`Start ${backend.name} to change its saved port, HTTPS and CORS.`}>
      {taken ? (
        <p className="settings-note warn" role="status">
          Another program is using port {backend.configuredPort ?? ''}, so {backend.name} could not start. Stop that program, or start on another port.
        </p>
      ) : (
        <p className="settings-note">Saved port: {backend.configuredPort ?? 'not set'}</p>
      )}
      <div className="settings-inline">
        <input id="settings-start-port" className="settings-number" inputMode="numeric" value={port} aria-invalid={value === null} aria-describedby="settings-start-port-help" onChange={(event) => { setPort(event.target.value); }} />
        <button type="button" disabled={!canEdit || value === null || start.isPending || backend.state === 'starting'} onClick={() => { if (value !== null) start.mutate(value); }}>
          Start on this port
        </button>
      </div>
      {start.error === null ? null : (
        <p className="settings-problem" role="alert">
          {errorMessage(start.error)}
        </p>
      )}
    </SettingRow>
  );
}
