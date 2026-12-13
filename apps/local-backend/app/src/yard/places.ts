import { atLeast, type Role } from '../api/team';
import type { BackendStatus } from '../api/types';
import type { GuideScreen } from '../guide';
import type { TabName } from '../shell/BackendView';
import type { Area, Place } from './signalStore';

export const PLACE_NAMES: Record<Place, string> = {
  mocks: 'Mocks',
  content: 'Content',
  runner: 'Requests',
  traffic: 'Traffic',
  settings: 'Settings',
};
/** The old tab each place draws. Requests (`RequestsScreen`), Mocks (`MocksScreen`) and Traffic (`TrafficScreen`) have their own screens. */
export const PLACE_RENDERERS: Record<Exclude<Place, 'runner' | 'mocks' | 'traffic'>, TabName> = {
  content: 'Data',
  settings: 'Settings',
};
/** The guide keeps its own page ids, which still use Signal's place names. */
export const PLACE_GUIDE: Record<Place, GuideScreen> = {
  mocks: 'endpoints',
  content: 'data',
  runner: 'requests',
  traffic: 'traffic',
  settings: 'settings',
};
export const AREA_NAMES: Record<Area, string> = {
  agents: 'Agents',
  share: 'Share',
};
/** What each area will hold, said plainly, for the page shown until its phase is built. */
export const AREA_ABOUT: Record<Area, string> = {
  agents: 'Let coding agents read a running backend and change it over MCP, with every batch of changes one click to undo.',
  share: 'Give someone a public, read-only link to a backend while the app runs, and revoke it at any time.',
};
/** The rail, in the design's order. */
export const RAIL = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'requests', label: 'Requests', icon: 'console' },
  { id: 'mocks', label: 'Mocks', icon: 'box' },
  { id: 'content', label: 'Content', icon: 'file' },
  { id: 'agents', label: 'Agents', icon: 'agent' },
  { id: 'share', label: 'Share', icon: 'share' },
] as const;
export type RailId = (typeof RAIL)[number]['id'];
/** Local modes supply owner; team modes supply the membership role. */
export function available(place: Place, _backend: BackendStatus, role: Role): boolean {
  return place !== 'settings' || atLeast(role, 'admin');
}
