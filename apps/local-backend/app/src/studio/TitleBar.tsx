import { useRef, useState } from 'react';
import type { BackendStatus } from '../api/types';
import { BRAND } from '../brand';
import { ContextMenu, EmptyState, Popover, Tabs, menuPosition } from '../components';
import type { MenuPosition } from '../components';
import { projectTabLabels, titleBarText as text } from './labels';
import { Icon } from './Icon';
import { HOME } from './projectStore';
import { useEngineActions } from './useEngineActions';

export function TitleBar({
  openProjects,
  activeProject,
  backends,
  onActivate,
  onClose,
  onReorder,
  onCreate,
  onOpen,
  onSelect,
  canManage,
  canCreate,
}: Readonly<{
  openProjects: readonly string[];
  activeProject: string;
  backends: readonly BackendStatus[];
  onActivate: (path: string) => void;
  onClose: (ids: readonly string[]) => void;
  onReorder: (ids: readonly string[]) => void;
  onCreate: () => void;
  onOpen: () => void;
  onSelect: (path: string) => void;
  canManage: (path: string) => boolean;
  canCreate: boolean;
}>) {
  const [runningOpen, setRunningOpen] = useState(false);
  const [menu, setMenu] = useState<MenuPosition | null>(null);
  const runningButton = useRef<HTMLButtonElement>(null);
  const engine = useEngineActions();
  const running = backends.filter((backend) => backend.state === 'running');
  const manageable = running.filter((backend) => canManage(backend.path));
  return (
    <div className="studio-titlebar" data-tauri-drag-region="deep">
      <span className="studio-brand">{BRAND.product.name}</span>
      <Tabs
        id="projects"
        variant="project"
        activeId={activeProject}
        labels={projectTabLabels}
        tabs={openProjects.map((path) => {
          const backend = backends.find((item) => item.path === path);
          return {
            id: path,
            title: path === HOME ? text.home : (backend?.name ?? path),
            icon: (
              <span className="studio-project-icon">
                <Icon name={path === HOME ? 'home' : 'box'} />
              </span>
            ),
            pinned: path === HOME,
            running: backend?.state === 'running',
          };
        })}
        onActivate={onActivate}
        onClose={onClose}
        onReorder={onReorder}
        onPin={() => undefined}
        onMakePermanent={() => undefined}
      />
      <button
        type="button"
        aria-label={text.plus}
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        onClick={(event) => {
          setMenu(menu ? null : menuPosition(event.currentTarget));
        }}
      >
        +
      </button>
      <ContextMenu
        label={text.projects}
        position={menu}
        onClose={() => {
          setMenu(null);
        }}
        items={[
          ...(canCreate
            ? [
                { id: 'new', label: text.newProject, onSelect: onCreate },
                { id: 'open', label: text.openProject, onSelect: onOpen },
              ]
            : []),
          ...backends.map((backend) => ({
            id: backend.path,
            label: backend.name,
            onSelect: () => {
              onSelect(backend.path);
            },
          })),
        ]}
      />
      <button
        ref={runningButton}
        className="studio-running"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={runningOpen}
        onClick={() => {
          setRunningOpen(!runningOpen);
        }}
      >
        <Icon name="traffic" /> {text.running(running.length)}
      </button>
      <Popover
        open={runningOpen}
        anchorRef={runningButton}
        label={text.manager}
        onClose={() => {
          setRunningOpen(false);
        }}
      >
        <div className="studio-running-list">
          <h2>{text.manager}</h2>
          {running.length === 0 ? (
            <EmptyState title={text.noRunning} text={text.startHint} />
          ) : (
            <>
              <ul>
                {running.map((backend) => (
                  <li key={backend.path}>
                    <span>{backend.name}</span>
                    <code>{backend.port === null ? text.noPort : `:${backend.port}`}</code>
                    {canManage(backend.path) && (
                      <button
                        type="button"
                        aria-label={text.stopProject(backend.name)}
                        disabled={engine.isPending}
                        onClick={() => {
                          engine.mutate({ kind: 'stop', paths: [backend.path] });
                        }}
                      >
                        {text.stop}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {manageable.length > 0 && (
                <button
                  type="button"
                  disabled={engine.isPending}
                  onClick={() => {
                    engine.mutate({
                      kind: 'stop',
                      paths: manageable.map((backend) => backend.path),
                    });
                  }}
                >
                  {text.stopAll}
                </button>
              )}
            </>
          )}
          {engine.error && <p role="alert">{engine.error.message}</p>}
        </div>
      </Popover>
    </div>
  );
}
