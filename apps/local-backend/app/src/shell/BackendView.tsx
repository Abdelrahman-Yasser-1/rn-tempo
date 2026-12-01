import { useRef, useState, type KeyboardEvent } from 'react';

import { useApi } from '../api/context';
import { atLeast } from '../api/team';
import { RoleProvider, useRole, useRoleOn } from '../hooks/team';

import type { BackendStatus } from '../api/types';
import { Content } from '../tabs/Content';
import { Dashboard } from '../tabs/Dashboard';
import { Data } from '../tabs/Data';
import { Endpoints } from '../tabs/Endpoints';
import { Inbox } from '../tabs/Inbox';
import { Logs } from '../tabs/Logs';
import { Media } from '../tabs/Media';
import { Settings } from '../tabs/Settings';
import { TeamTab } from '../tabs/Team';
import { Users } from '../tabs/Users';
import { EmptyState } from '../components';
import { Write } from '../hooks/team';
import { useEngineActions } from '../hooks/useEngineActions';
import { StatusDot } from '../ui/bits';
const sectionText = {
  startTitle: 'Start the backend',
  startHint: 'Start the backend to use this section. Use Start in the toolbar.',
  start: 'Start',
  askAdmin: 'Ask an admin to start this backend.',
};

export const TABS = [
  'Dashboard',
  'Endpoints',
  'Data',
  'Media',
  'Users',
  'Content',
  'Logs',
  'Inbox',
  'Settings',
  'Team',
] as const;
export type TabName = (typeof TABS)[number];

/** The tabs that read the engine's admin API need a running backend; a stopped one gets one sentence. */
export function BackendOnly({
  backend,
  show,
}: {
  backend: BackendStatus;
  show: (path: string) => React.ReactNode;
}) {
  const engine = useEngineActions();
  if (backend.state !== 'running')
    return (
      <>
        <Write need="admin">
          <EmptyState
            title={sectionText.startTitle}
            text={sectionText.startHint}
            primaryAction={{
              label: sectionText.start,
              onClick: () => {
                if (!engine.isPending && backend.state !== 'starting')
                  engine.mutate({ kind: 'start', paths: [backend.path] });
              },
            }}
          />
        </Write>
        <WriteStoppedHint />
        {engine.error && <p role="alert">{engine.error.message}</p>}
      </>
    );
  return <>{show(backend.path)}</>;
}
function WriteStoppedHint() {
  const role = useRole();
  return atLeast(role, 'admin') ? null : (
    <EmptyState title={sectionText.startTitle} text={sectionText.askAdmin} />
  );
}

export function backendRenderers(
  onOpen: (path: string) => void,
): Record<TabName, (backend: BackendStatus) => React.ReactNode> {
  return {
    Dashboard: (b) => <Dashboard backend={b} />,
    Data: (b) => <BackendOnly backend={b} show={(path) => <Data backend={path} />} />,
    Media: (b) => <BackendOnly backend={b} show={() => <Media backend={b} />} />,
    Users: (b) => <BackendOnly backend={b} show={(path) => <Users backend={path} />} />,
    Logs: (b) => <BackendOnly backend={b} show={() => <Logs backend={b} />} />,
    Inbox: (b) => <BackendOnly backend={b} show={(path) => <Inbox backend={path} />} />,
    Settings: (b) => (
      <BackendOnly backend={b} show={() => <Settings backend={b} onOpen={onOpen} />} />
    ),
    Content: (b) => <BackendOnly backend={b} show={(path) => <Content backend={path} />} />,
    Endpoints: (b) => <BackendOnly backend={b} show={(path) => <Endpoints backend={path} />} />,
    Team: (b) => <BackendOnly backend={b} show={(path) => <TeamTab backend={path} />} />,
  };
}

/** The tabs of one backend: eight everywhere, plus Team on a team server for admins and the owner (Settings is theirs there too). */
export function BackendView({
  backend,
  onOpen,
  render,
}: {
  backend: BackendStatus;
  onOpen: (path: string) => void;
  render?: Partial<Record<TabName, (backend: BackendStatus) => React.ReactNode>>;
}) {
  const api = useApi();
  const role = useRoleOn(backend.path);
  const team = api.team !== null;
  const admin = atLeast(role, 'admin');
  const tabs = TABS.filter((name) =>
    name === 'Team' ? team && admin : name === 'Settings' ? !team || admin : true,
  );
  const [tab, setTab] = useState<TabName>('Dashboard');
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = (index + step + tabs.length) % tabs.length;
    const name = tabs[next];
    if (name !== undefined) {
      setTab(name);
      refs.current[next]?.focus();
    }
  };

  const renderers = { ...backendRenderers(onOpen), ...render };
  const draw = renderers[tab];

  return (
    <RoleProvider role={role}>
      <div className="project-view">
        <header>
          <h1>
            <StatusDot state={backend.state} /> {backend.name}
          </h1>
          <code className="path">{backend.path}</code>
        </header>
        <div className="tabs" role="tablist" aria-label="Backend sections">
          {tabs.map((name, index) => (
            <button
              key={name}
              ref={(element) => {
                refs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`tab-${name}`}
              aria-selected={tab === name}
              aria-controls="panel"
              tabIndex={tab === name ? 0 : -1}
              onClick={() => {
                setTab(name);
              }}
              onKeyDown={(event) => {
                onKeyDown(event, index);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="panel" role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`}>
          {draw(backend)}
        </div>
      </div>
    </RoleProvider>
  );
}
