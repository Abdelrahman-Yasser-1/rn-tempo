import type { BackendStatus } from '../api/types';
import { useApi } from '../api/context';
import { atLeast } from '../api/team';
import { EmptyState } from '../components';
import { RoleProvider, useRoleOn } from '../hooks/team';
import { backendRenderers } from '../shell/BackendView';
import { sectionById } from './sections';
import type { SectionId } from './sections';
import { sectionText, upcomingSections } from './sectionText';

/** A section owns only its content; the Studio workbench owns its navigation. */
export function SectionPage({
  section,
  backend,
  onOpen,
}: Readonly<{ section: SectionId; backend: BackendStatus; onOpen: (path: string) => void }>) {
  const api = useApi();
  const role = useRoleOn(backend.path);
  const item = sectionById(section);
  const permitted =
    section === 'team'
      ? api.team !== null && atLeast(role, 'admin')
      : section !== 'settings' || api.team === null || atLeast(role, 'admin');
  const upcoming = item.oldTab === null ? upcomingSections[item.id] : null;
  return (
    <RoleProvider role={role}>
      {!permitted ? (
        <EmptyState title={item.label} text={sectionText.unavailable} />
      ) : upcoming ? (
        <EmptyState
          title={item.label}
          text={`${upcoming.text} ${sectionText.release(upcoming.area)}`}
        />
      ) : (
        item.oldTab && backendRenderers(onOpen)[item.oldTab](backend)
      )}
    </RoleProvider>
  );
}
