import type { BackendStatus } from '../api/types';
import { EmptyState, Tabs, tabWiring } from '../components';
import { SectionPage } from './SectionPage';
import { editorTabLabels, workbenchText as text } from './labels';
import type { ProjectUI } from './projectStore';
import { sectionById, isSectionId } from './sections';
import type { SectionId } from './sections';

export function Workbench({
  backend,
  project,
  onSection,
  onClose,
  onReorder,
  onEnvironment,
  onOpen,
  onPermanent,
}: Readonly<{
  backend: BackendStatus;
  project: ProjectUI;
  onSection: (id: SectionId) => void;
  onClose: (ids: readonly string[]) => void;
  onReorder: (ids: readonly string[]) => void;
  onEnvironment: (value: string) => void;
  onOpen: (path: string) => void;
  onPermanent?: (id: SectionId) => void;
}>) {
  const group = `workbench-${backend.path}`;
  const section = project.section ? sectionById(project.section) : null;
  const wiring = project.section ? tabWiring(group, project.section) : null;
  return (
    <div className="studio-workbench">
      <div className="studio-workbench-tabs">
        <Tabs
          id={group}
          variant="editor"
          tabs={project.tabs.map((id) => ({
            id,
            title: sectionById(id).label,
            preview: project.previews?.includes(id),
          }))}
          activeId={project.section}
          labels={editorTabLabels}
          onActivate={(id) => {
            if (isSectionId(id)) onSection(id);
          }}
          onClose={onClose}
          onReorder={onReorder}
          onPin={(id) => {
            if (isSectionId(id)) onPermanent?.(id);
          }}
          onMakePermanent={(id) => {
            if (isSectionId(id)) onPermanent?.(id);
          }}
        />
        <label className="studio-environment">
          {text.environment}
          <select
            aria-label={text.environment}
            value={project.environment}
            onChange={(event) => {
              onEnvironment(event.target.value);
            }}
          >
            <option>{project.environment}</option>
          </select>
        </label>
      </div>
      {project.tabs
        .filter((id) => id !== project.section)
        .map((id) => {
          const ids = tabWiring(group, id);
          return (
            <div key={id} hidden id={ids.panelId} role="tabpanel" aria-labelledby={ids.tabId} />
          );
        })}
      <div
        className="studio-workbench-page"
        role={wiring ? 'tabpanel' : undefined}
        id={wiring?.panelId}
        aria-labelledby={wiring?.tabId}
        tabIndex={0}
      >
        {!section ? (
          <EmptyState title={text.emptyTitle} text={text.emptyText} />
        ) : (
          <SectionPage
            key={`${backend.path}:${section.id}`}
            section={section.id}
            backend={backend}
            onOpen={onOpen}
          />
        )}
      </div>
    </div>
  );
}
