import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { BackendStatus, Definition } from '../api/types';
import { ConfirmDialog } from '../components';
import { useTips } from '../guide/Tip';
import { keys, useAdminQuery } from '../hooks/lb';
import { useRole } from '../hooks/team';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import { canEditSettings } from '../yard/places';

import { BackupSection } from './BackupSection';
import { changesOf, definitionFrom, formFrom, needsRestart, problemsOf, type SettingsForm } from './draft';
import { PushSection } from './PushSection';
import { responsesChanges, responsesValue, withResponses } from './responses';
import { ResponsesSection } from './ResponsesSection';
import { ServerSection, StoppedServer } from './ServerSection';
import { SignInSection } from './SignInSection';
import { SimulateSection } from './SimulateSection';
import { TeamSection } from './TeamSection';
import { TestsSection } from './TestsSection';
import { TrustSection } from './TrustSection';
import { simulationOf } from './simulate';

import './settings.css';
import { Skeleton } from '../ui/Skeleton';

export type SectionId = 'server' | 'responses' | 'simulate' | 'signin' | 'push' | 'tests' | 'team' | 'trust' | 'backup';

const SECTIONS: readonly { id: SectionId; label: string; about: string }[] = [
  { id: 'server', label: 'Server and HTTPS', about: '' },
  { id: 'responses', label: 'Responses', about: 'defaults for every endpoint; an endpoint can set its own' },
  { id: 'simulate', label: 'Simulate', about: 'slow, failing or offline on purpose, and test mode' },
  { id: 'signin', label: 'Sign-in and OAuth', about: 'the OAuth mock, tokens, and who can issue them' },
  { id: 'push', label: 'Push and webhooks', about: 'keys, targets, retries, and the capture inbox' },
  { id: 'tests', label: 'Automated tests', about: 'for UI tests and CI runs' },
  { id: 'team', label: 'Team', about: 'who can open this backend and what they may do; changes save at once' },
  { id: 'trust', label: 'Folder trust', about: 'whether this folder may run its handler code; changes save at once' },
  { id: 'backup', label: 'Backup', about: 'export, restore and the tools of this backend' },
];

/** The addresses shown under Server and HTTPS, or the saved port of a backend that is not running. */
function serverAbout(backend: BackendStatus): string {
  if (backend.state === 'running' && backend.scheme !== null && backend.port !== null) return `${backend.scheme}://localhost:${String(backend.port)}`;
  return backend.configuredPort === null ? 'not running' : `not running · saved port ${String(backend.configuredPort)}`;
}

/**
 * Settings (S1): one page per backend, a section list, and a single save bar that appears only when something changed.
 * Server and HTTPS (S2), Responses, Simulate (S3) and Sign-in and OAuth (S4) are drafts the bar saves together: the
 * response defaults with `PUT /settings/responses`, the rest in one `PUT /definition`. Push and webhooks (S5) holds
 * secrets, so its keys and targets save at once with their own buttons, and so do Team (S7), kept by the team server,
 * and Backup's tools. Removing the backend calls `onRemoved`, so the window can leave the page. Roles below admin see every section read-only. `request` opens a section from outside, such as Open Simulate on the simulation notice; a
 * new `seq` opens it again.
 */
export function SettingsPage({ backend, onOpen, onRemoved, request }: { backend: BackendStatus; onOpen: (path: string) => void; onRemoved?: () => void; request?: { section: SectionId; seq: number } }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const role = useRole();
  const tips = useTips();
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

  const sections = SECTIONS.filter((section) => (section.id !== 'team' || (team && canEdit)) && (section.id !== 'trust' || role === 'owner'));
  const data = running ? definition.data : undefined;
  const base = data === undefined ? null : formFrom(data);
  const form = draft ?? base;
  const changes = base === null || form === null ? [] : changesOf(base, form);
  const problems = form === null ? {} : problemsOf(form);
  const valid = Object.keys(problems).length === 0;
  const restart = base !== null && form !== null && running && needsRestart(base, form);
  /** The response defaults save through their own settings route, so the bar knows which of its changes they are. */
  const responseChanges = base === null || form === null ? [] : responsesChanges(base.responses, form.responses);

  const update = (change: (value: SettingsForm) => SettingsForm) => {
    if (form === null) return;
    setSaved(null);
    setDraft(change(form));
  };
  const save = useMutation({
    mutationFn: async () => {
      if (data === undefined || form === null) return;
      const responses = responseChanges.length > 0 ? responsesValue(form.responses) : null;
      let next = data;
      if (changes.length > responseChanges.length) {
        next = definitionFrom(data, form, team);
        await adminSend(api, backend.path, 'PUT', '/definition', next);
      }
      if (responses !== null) {
        await adminSend(api, backend.path, 'PUT', '/settings/responses', responses);
        next = withResponses(next, responses);
      }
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
    needsRunning(definition.isError ? <ErrorNote error={definition.error} /> : data === undefined ? <Skeleton label="Reading the settings" variant="settings" /> : body(data));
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
    responses: () => loaded(() => (form === null || base === null ? null : <ResponsesSection form={form} saved={base.responses} problems={problems} update={update} />)),
    simulate: () => loaded(() => (form === null ? null : <SimulateSection backend={backend} form={form} problems={problems} update={update} />)),
    signin: () => loaded(() => (form === null ? null : <SignInSection backend={backend} team={team} form={form} problems={problems} update={update} />)),
    push: () => loaded((value) => <PushSection backend={backend} definition={value} canEdit={canEdit} />),
    tests: () => null,
    team: () => needsRunning(<TeamSection backend={backend} />),
    trust: () => needsRunning(<TrustSection backend={backend} />),
    backup: () => <BackupSection backend={backend} onOpen={onOpen} onRemoved={() => { onRemoved?.(); }} />,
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
      <nav className="settings-nav" aria-label="Settings sections" data-scroll-x>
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
        {/* The save bar explains itself when a change appears; no tip repeats it (UX-19). */}
        {canEdit ? null : (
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
                <TestsSection backend={backend} canEdit={canEdit} onSimulate={() => { open('simulate'); }} />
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
            <span>{changes.join(', ')}. Nothing is saved until you save.</span>
            <button type="button" className="ghost" disabled={save.isPending} onClick={() => { setDiscarding(true); }}>
              Discard
            </button>
            <button type="button" className="primary" disabled={!valid || save.isPending} aria-keyshortcuts="Meta+S Control+S" onClick={() => { save.mutate(); }}>
              {restart ? 'Save and restart' : 'Save'}
            </button>
          </div>
        ) : null}
        {save.error === null ? null : <ErrorNote error={errorMessage(save.error)} />}
        {/* Tips are an app preference, so this sits at the foot of every section, not in one of them (T17.M16). */}
        <p className="settings-tips">
          <button type="button" className="signal-quiet" onClick={() => { tips.setEnabled(!tips.enabled); }}>
            {tips.enabled ? 'Hide all tips' : 'Show tips'}
          </button>
        </p>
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
