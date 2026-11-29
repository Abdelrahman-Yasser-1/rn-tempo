import type { BackendStatus } from '../api/types';
import { EmptyState, StatusChip } from '../components';
import { copy, footerText as text } from './labels';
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
            {drawer}
          </button>
        ))}
      </div>
      <div className="studio-statuses">
        {text.statuses.map((name) => (
          <StatusChip key={name} tone="neutral" icon="○" text={text.notSetUp(name)} />
        ))}
      </div>
      {backend && (
        <StatusChip
          tone={backend.state === 'running' ? 'ok' : backend.state === 'error' ? 'bad' : 'neutral'}
          icon="●"
          text={`${backend.state}${backend.port === null ? '' : ` · :${backend.port}`}`}
        />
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
          {text.sidebar}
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
          {text.drawer}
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
          {text.context}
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
