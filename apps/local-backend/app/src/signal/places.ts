import { atLeast, type Role } from '../api/team';
import type { BackendStatus } from '../api/types';
import type { TabName } from '../shell/BackendView';
import type { Place } from './signalStore';

export const PLACE_NAMES: Record<Place, string> = {
  endpoints: 'Endpoints',
  requests: 'Requests',
  data: 'Data',
  traffic: 'Traffic',
  settings: 'Settings',
};
export const PLACE_RENDERERS: Record<Exclude<Place, 'requests'>, TabName> = {
  endpoints: 'Endpoints',
  data: 'Data',
  traffic: 'Logs',
  settings: 'Settings',
};
/** Local modes supply owner; team modes supply the membership role. */
export function available(place: Place, _backend: BackendStatus, role: Role): boolean {
  return place !== 'requests' && (place !== 'settings' || atLeast(role, 'admin'));
}
