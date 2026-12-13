import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { useRole } from '../hooks/team';

import { TeamAudit } from './TeamAudit';
import { TeamKeys } from './TeamKeys';
import { AllAccounts, TeamMembers } from './TeamMembers';

/**
 * Team (S7), on a team server and for admins and the owner only (the team routes are admin routes): the members with
 * their roles, invite, the two-step reset and Remove, the API keys, the audit log, and for the server owner every account of the server. Team changes
 * are kept by the team server, not in `backend.json`, so each one saves at once, as push keys do; the save bar never
 * holds them.
 */
export function TeamSection({ backend }: { backend: BackendStatus }) {
  const team = useApi().team;
  const role = useRole();
  if (team === null) return <p className="settings-note">Team needs a team server.</p>;
  return (
    <>
      <p className="settings-note">Team changes save at once on the team server. They are not part of the backend&apos;s settings, so the save bar does not hold them.</p>
      <TeamMembers team={team} backend={backend.path} />
      <TeamKeys team={team} backend={backend.path} />
      <TeamAudit team={team} backend={backend.path} />
      {role === 'owner' ? <AllAccounts team={team} /> : null}
    </>
  );
}
