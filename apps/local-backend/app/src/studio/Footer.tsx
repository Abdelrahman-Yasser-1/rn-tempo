import type { BackendStatus } from '../api/types';
import { EmptyState } from '../components';
import { copy, footerText as text } from './labels';
import { Icon } from './Icon';
import { DRAWERS } from './projectStore';
import type { Drawer, ProjectUI } from './projectStore';

export function Footer({
  backend,
  project,
  onDrawer,
  onToggle,
}: Readonly<{
  backend?: BackendStatus;
  project?: ProjectUI;
  onDrawer: (drawer: Drawer) => void;
  onToggle: (panel: 'sidebar' | 'right' | 'drawer') => void;
}>) {
  return (
    <footer className="studio-footer">
      <div role="group" aria-label={text.drawers}>
        {DRAWERS.map((drawer) => (
          <button
            key={drawer}
            type="button"
            disabled={!project}
            aria-pressed={project?.drawer === drawer}
            onClick={() => {
              onDrawer(drawer);
            }}
          >
            <Icon
              name={
                {
                  Console: 'console',
                  Runner: 'play',
                  Cookies: 'cookie',
                  Vault: 'lock',
                  Trash: 'trash',
                }[drawer]
              }
            />
            {drawer}
          </button>
        ))}
      </div>
      <div className="studio-statuses">
        {text.statuses.map((name) => (
          <span className="studio-status" key={name}>
            <i aria-hidden="true" />
            {text.notSetUp(name)}
          </span>
        ))}
      </div>
      {backend && (
        <span className="studio-status" data-state={backend.state}>
          <i aria-hidden="true" />
          {`${backend.state}${backend.port === null ? '' : ` · :${backend.port}`}`}
        </span>
      )}
      <div role="group" aria-label={text.layout}>
        <button
          type="button"
          aria-label={text.sidebarToggle}
          aria-pressed={project?.sidebarVisible ?? false}
          disabled={!project}
          onClick={() => {
            onToggle('sidebar');
          }}
        >
          <Icon name="sidebar" />
        </button>
        <button
          type="button"
          aria-label={text.drawerToggle}
          aria-pressed={Boolean(project?.drawer)}
          disabled={!project}
          onClick={() => {
            onToggle('drawer');
          }}
        >
          <Icon name="drawer" />
        </button>
        <button
          type="button"
          aria-label={text.rightToggle}
          aria-pressed={project?.rightVisible ?? false}
          disabled={!project}
          onClick={() => {
            onToggle('right');
          }}
        >
          <Icon name="sidebar" />
        </button>
      </div>
    </footer>
  );
}
export function BottomDrawer({
  drawer,
  onClose,
}: Readonly<{ drawer: Drawer; onClose: () => void }>) {
  return (
    <section className="studio-drawer" role="region" aria-label={text.bottomDrawer}>
      <div className="studio-drawer-heading">
        <strong>{drawer}</strong>
        <button type="button" aria-label={text.closeDrawer} onClick={onClose}>
          ×
        </button>
      </div>
      <EmptyState title={drawer} text={copy.later} />
    </section>
  );
}
