import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { BackendStatus, Definition } from '../api/types';
import { ConfirmDialog } from '../components';
import { Tip } from '../guide/Tip';
import { keys, useAdminQuery } from '../hooks/lb';
import { useRole } from '../hooks/team';
import { errorMessage } from '../lib/errors';
import { SettingsOauth } from '../tabs/SettingsOauth';
import { SettingsPush } from '../tabs/SettingsPush';
import { SettingsResponses } from '../tabs/SettingsResponses';
import { SettingsTools } from '../tabs/SettingsTools';
import { SettingsWebhooks } from '../tabs/SettingsWebhooks';
import { TeamTab } from '../tabs/Team';
import { ErrorNote } from '../ui/bits';
import { canEditSettings } from '../yard/places';

import { changesOf, definitionFrom, formFrom, needsRestart, problemsOf, type SettingsForm } from './draft';
import { SignInRows, TestsSection } from './OtherSections';
import { ServerSection, StoppedServer } from './ServerSection';
import { SimulateSection } from './SimulateSection';
import { simulationOf } from './simulate';

import './settings.css';

export type SectionId = 'server' | 'responses' | 'simulate' | 'signin' | 'push' | 'tests' | 'team' | 'backup';

const SECTIONS: readonly { id: SectionId; label: string; about: string }[] = [
  { id: 'server', label: 'Server and HTTPS', about: '' },
  { id: 'responses', label: 'Responses', about: 'defaults for every endpoint; an endpoint can set its own' },
  { id: 'simulate', label: 'Simulate', about: 'slow, failing or offline on purpose, and test mode' },
  { id: 'signin', label: 'Sign-in and OAuth', about: 'tokens, the upload limit and the OAuth sign-in mock' },
  { id: 'push', label: 'Push and webhooks', about: 'what Send to app and changes to records use' },
  { id: 'tests', label: 'Automated tests', about: 'for UI tests and CI runs' },
  { id: 'team', label: 'Team', about: 'who can open this backend, and what they may do' },
  { id: 'backup', label: 'Backup', about: 'export, restore and the tools of this backend' },
];

/** The addresses shown under Server and HTTPS, or the saved port of a backend that is not running. */
function serverAbout(backend: BackendStatus): string {
  if (backend.state === 'running' && backend.scheme !== null && backend.port !== null) return `${backend.scheme}://localhost:${String(backend.port)}`;
  return backend.configuredPort === null ? 'not running' : `not running · saved port ${String(backend.configuredPort)}`;
}

/**
 * Settings (S1): one page per backend, a section list, and a single save bar that appears only when something changed.
 * Server and HTTPS (S2), Simulate (S3) and the token rows of Sign-in are drafts the bar saves together in one
 * `PUT /definition`. The other sections still use the older forms, each with its own save, until their screens are
 * built. Roles below admin see every section read-only. `request` opens a section from outside, such as Open Simulate
 * on the simulation notice; a new `seq` opens it again.
 */
export function SettingsPage({ backend, onOpen, request }: { backend: BackendStatus; onOpen: (path: string) => void; request?: { section: SectionId; seq: number } }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const role = useRole();
  const canEdit = canEditSettings(role);
  const team = api.team !== null;
  const running = backend.state === 'running';
  const definition = useAdminQuery<Definition>(backend.path, '/definition', { enabled: running });
  const certs = useQuery({ queryKey: keys.admin(backend.path, 'certs'), queryFn: () => api.certInfo(backend.path) });
  const [current, setCurrent] = useState<SectionId>('server');
  const [seen, setSeen] = useState<ReadonlySet<SectionId>>(() => new Set(['server']));
  const [draft, setDraft] = useState<SettingsForm | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  const sections = SECTIONS.filter((section) => section.id !== 'team' || (team && canEdit));
  const data = running ? definition.data : undefined;
  const base = data === undefined ? null : formFrom(data);
  const form = draft ?? base;
  const changes = base === null || form === null ? [] : changesOf(base, form, team);
  const problems = form === null ? {} : problemsOf(form);
  const valid = Object.keys(problems).length === 0;
  const restart = base !== null && form !== null && running && needsRestart(base, form);

  const update = (change: (value: SettingsForm) => SettingsForm) => {
    if (form === null) return;
    setSaved(null);
    setDraft(change(form));
  };
  const save = useMutation({
    mutationFn: async () => {
      if (data === undefined || form === null) return;
      const next = definitionFrom(data, form, team);
      await adminSend(api, backend.path, 'PUT', '/definition', next);
      queryClient.setQueryData(keys.admin(backend.path, '/definition'), next);
      setDraft(null);
      if (restart) {
        await api.stopBackend(backend.path);
        await api.startBackend(backend.path, null);
      }
    },
    onSuccess: () => {
      setSaved(restart ? `Saved. ${backend.name} restarted with the new settings.` : 'Saved. The app sees it on its next request.');
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.backends });
      await queryClient.invalidateQueries({ queryKey: keys.of(backend.path) });
    },
  });
  const open = (id: SectionId) => {
    setCurrent(id);
    setSeen((previous) => (previous.has(id) ? previous : new Set([...previous, id])));
  };
  const [handled, setHandled] = useState<number | null>(null);
  if (request !== undefined && request.seq !== handled) {
    setHandled(request.seq);
    open(request.section);
  }
  const discard = () => {
    setDiscarding(false);
    setDraft(null);
    save.reset();
  };

  const dirty = canEdit && changes.length > 0;
  const simulating = data !== undefined && simulationOf(data).length > 0;
  const needsRunning = (body: ReactNode) => (running ? body : <p className="settings-note">Start {backend.name} to see and change these settings.</p>);
  const loaded = (body: (value: Definition) => ReactNode) =>
    needsRunning(definition.isError ? <ErrorNote error={definition.error} /> : data === undefined ? <p className="settings-note">Loading the settings…</p> : body(data));
  const body: Record<SectionId, () => ReactNode> = {
    server: () => (
      <>
        {running ? null : <StoppedServer backend={backend} canEdit={canEdit} />}
        {running && form !== null && base !== null ? (
          <ServerSection backend={backend} form={form} base={base} problems={problems} update={update} certs={certs.data} />
        ) : running ? (
          loaded(() => null)
        ) : null}
      </>
    ),
    responses: () => loaded((value) => <SettingsResponses key={JSON.stringify([value.responses, value.responseTemplates])} backend={backend} definition={value} />),
    simulate: () => loaded(() => (form === null ? null : <SimulateSection backend={backend} form={form} problems={problems} update={update} />)),
    signin: () =>
      loaded(() => (
        <>
          {form === null ? null : <SignInRows form={form} problems={problems} update={update} />}
          <SettingsOauth backend={backend} />
        </>
      )),
    push: () =>
      needsRunning(
        <>
          <SettingsWebhooks backend={backend} />
          {canEdit ? <SettingsPush backend={backend} /> : <p className="settings-note">Push keys are shown to admins only.</p>}
        </>,
      ),
    tests: () => null,
    team: () => needsRunning(<TeamTab backend={backend.path} />),
    backup: () => <SettingsTools backend={backend} onOpen={onOpen} />,
  };
  const currentSection = sections.find((section) => section.id === current) ?? sections[0];

  return (
    <div
      className="settings"
      onKeyDown={(event) => {
        if (!dirty) return;
        if (event.key === 's' && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
          event.preventDefault();
          if (valid && !save.isPending) save.mutate();
        } else if (event.key === 'Escape' && !event.defaultPrevented) {
          event.preventDefault();
          setDiscarding(true);
        }
      }}
    >
      <nav className="settings-nav" aria-label="Settings sections">
        <p className="settings-nav-group">{backend.name}</p>
        <ul>
          {sections.map((section) => (
            <li key={section.id}>
              <button type="button" aria-current={section.id === currentSection?.id ? 'page' : undefined} onClick={() => { open(section.id); }}>
                {section.label}
                {section.id === 'simulate' && simulating ? (
                  <span className="settings-nav-on" aria-hidden="true">
                    on
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="settings-main">
        <div className="settings-head">
          <h2>{currentSection?.label}</h2>
          <p>{currentSection?.id === 'server' ? serverAbout(backend) : currentSection?.about}</p>
        </div>
        {canEdit ? (
          <Tip id="settings-save-bar" screen="settings">
            Changes to Server and HTTPS, Simulate and the token settings wait in the save bar until you save them.
          </Tip>
        ) : (
          <div className="settings-callout settings-view-only" role="status" aria-label="View only">
            <strong>View only</strong>
            <p>You are {role === 'admin' || role === 'editor' ? 'an' : 'a'} {role} on this team server. Ask an admin to change settings.</p>
          </div>
        )}
        {saved === null ? null : (
          <p className="settings-saved" role="status">
            {saved}
          </p>
        )}
        {sections
          .filter((section) => section.id === currentSection?.id || seen.has(section.id))
          .map((section) => (
            <section key={section.id} className="settings-section" aria-label={section.label} hidden={section.id !== currentSection?.id}>
              {section.id === 'tests' ? (
                <TestsSection onSimulate={() => { open('simulate'); }} />
              ) : (
                <fieldset className="settings-fieldset" disabled={!canEdit}>
                  {body[section.id]()}
                </fieldset>
              )}
            </section>
          ))}
        {dirty ? (
          <div className="settings-savebar" role="region" aria-label="Unsaved changes">
            <strong>
              {changes.length} unsaved change{changes.length === 1 ? '' : 's'}
            </strong>
            <span>{changes.join(', ')}</span>
            <button type="button" className="ghost" disabled={save.isPending} onClick={() => { setDiscarding(true); }}>
              Discard
            </button>
            <button type="button" className="primary" disabled={!valid || save.isPending} aria-keyshortcuts="Meta+S Control+S" onClick={() => { save.mutate(); }}>
              {restart ? 'Save and restart' : 'Save'}
            </button>
          </div>
        ) : null}
        {save.error === null ? null : <ErrorNote error={errorMessage(save.error)} />}
      </div>
      <ConfirmDialog
        open={discarding}
        title={`Discard ${String(changes.length)} unsaved change${changes.length === 1 ? '' : 's'}?`}
        description={`${changes.join(', ')} go back to the saved values.`}
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        danger
        onCancel={() => { setDiscarding(false); }}
        onConfirm={discard}
      />
    </div>
  );
}
