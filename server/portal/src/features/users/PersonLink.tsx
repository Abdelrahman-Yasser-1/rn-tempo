import { Link } from 'react-router';

import { useMay } from '../session/session.ts';

type Props = { person: Readonly<{ id: number; name: string; email: string }> };

/** The name of a person, and the way to their page for roles that may look at people. */
export function PersonLink({ person: { id, name, email } }: Props) {
  const mayLook = useMay()('users:read');
  const shown = <bdi>{name.trim() || email}</bdi>;
  return mayLook ? <Link to={`/users/${id}`}>{shown}</Link> : shown;
}
