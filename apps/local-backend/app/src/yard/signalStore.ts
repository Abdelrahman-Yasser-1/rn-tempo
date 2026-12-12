/**
 * A backend's own places. Mocks, Content and Requests sit on the rail; Traffic and Settings open from the backend's
 * card. Requests is `runner` here, because Signal saved its traffic list as `requests` and the loader still sends those
 * to Mocks.
 */
export const PLACES = ['mocks', 'content', 'runner', 'traffic', 'settings'] as const;
export type Place = (typeof PLACES)[number];
/** Rail places that belong to no single backend. */
export const AREAS = ['agents', 'share'] as const;
export type Area = (typeof AREAS)[number];
export type Route =
  | { kind: 'home' }
  | { kind: 'place'; backend: string; place: Place; item?: string }
  | { kind: 'area'; area: Area };
export type SignalState = Readonly<{
  version: 2;
  route: Route;
  sidebarVisible: boolean | null;
  expanded: readonly string[];
  recentBackends: readonly string[];
  lastPlace: Readonly<Record<string, Place>>;
}>;
export const SIGNAL_STORAGE_KEY = 'mockyard.signal.v2';
// Kept here so C10 can remove Studio without losing the migration.
const STUDIO_KEY = 'studio.ui.v1';
const STUDIO_HOME = 'studio://home';
/**
 * Signal's place names, as version 2 saved them before the Night Yard shell (T17.C14). The version stays 2 and the
 * loader renames them: Endpoints became Mocks, Data became Content, and Signal's Requests place opens Mocks.
 */
const SIGNAL_PLACES: Readonly<Record<string, Place>> = {
  endpoints: 'mocks',
  data: 'content',
  requests: 'mocks',
};
export const initialSignalState = (): SignalState => ({
  version: 2,
  route: { kind: 'home' },
  sidebarVisible: null,
  expanded: [],
  recentBackends: [],
  lastPlace: {},
});
export type SignalAction =
  | { type: 'home' }
  | { type: 'open'; backend: string; place?: Place }
  | { type: 'place'; place: Place }
  | { type: 'area'; area: Area }
  | { type: 'toggleSidebar'; automaticVisible?: boolean }
  | { type: 'expand'; backend: string; open: boolean }
  | { type: 'forget'; backend: string };
export function signalReducer(state: SignalState, action: SignalAction): SignalState {
  switch (action.type) {
    case 'home':
      return { ...state, route: { kind: 'home' } };
    case 'area':
      return { ...state, route: { kind: 'area', area: action.area } };
    case 'open': {
      const place = action.place ?? state.lastPlace[action.backend] ?? 'mocks';
      return {
        ...state,
        route: { kind: 'place', backend: action.backend, place },
        expanded: [...new Set([...state.expanded, action.backend])],
        recentBackends: [
          action.backend,
          ...state.recentBackends.filter((path) => path !== action.backend),
        ].slice(0, 8),
        lastPlace: { ...state.lastPlace, [action.backend]: place },
      };
    }
    case 'place':
      return state.route.kind !== 'place'
        ? state
        : signalReducer(state, { type: 'open', backend: state.route.backend, place: action.place });
    case 'toggleSidebar':
      return {
        ...state,
        sidebarVisible: !(state.sidebarVisible ?? action.automaticVisible ?? true),
      };
    case 'expand':
      return {
        ...state,
        expanded: action.open
          ? [...new Set([...state.expanded, action.backend])]
          : state.expanded.filter((path) => path !== action.backend),
      };
    case 'forget': {
      const lastPlace = Object.fromEntries(Object.entries(state.lastPlace).filter(([path]) => path !== action.backend));
      return {
        ...state,
        route:
          state.route.kind === 'place' && state.route.backend === action.backend
            ? { kind: 'home' }
            : state.route,
        expanded: state.expanded.filter((path) => path !== action.backend),
        recentBackends: state.recentBackends.filter((path) => path !== action.backend),
        lastPlace,
      };
    }
  }
}
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export const isPlace = (value: unknown): value is Place => PLACES.some((place) => place === value);
const isArea = (value: unknown): value is Area => AREAS.some((area) => area === value);
/** Renames Signal's saved place names in place; anything else is left for `valid` to judge. */
function migrate(value: unknown): unknown {
  if (!record(value)) return value;
  const rename = (place: unknown) =>
    typeof place === 'string' && Object.hasOwn(SIGNAL_PLACES, place) ? SIGNAL_PLACES[place] : place;
  const route = record(value.route) && value.route.kind === 'place'
    ? { ...value.route, place: rename(value.route.place) }
    : value.route;
  // Requests was a rail area until it got its screen (phase E); it belongs to a backend now, so the window opens Home.
  const area = record(value.route) && value.route.kind === 'area' && value.route.area === 'requests' ? { kind: 'home' } : route;
  const lastPlace = record(value.lastPlace)
    ? Object.fromEntries(Object.entries(value.lastPlace).map(([path, place]) => [path, rename(place)]))
    : value.lastPlace;
  return { ...value, route: area, lastPlace };
}
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.every((path: unknown) => typeof path === 'string' && path.length > 0) &&
  new Set(value).size === value.length;
function valid(value: unknown): value is SignalState {
  if (!record(value) || value.version !== 2 || !record(value.route)) return false;
  const route = value.route;
  return (
    (route.kind === 'home' ||
      (route.kind === 'area' && isArea(route.area)) ||
      (route.kind === 'place' &&
        typeof route.backend === 'string' &&
        route.backend.length > 0 &&
        isPlace(route.place) &&
        (route.item === undefined || typeof route.item === 'string'))) &&
    (value.sidebarVisible === null || typeof value.sidebarVisible === 'boolean') &&
    strings(value.expanded) &&
    strings(value.recentBackends) &&
    value.recentBackends.length <= 8 &&
    record(value.lastPlace) &&
    Object.values(value.lastPlace).every(isPlace)
  );
}
export function saveSignalState(state: SignalState, storage?: StoragePort): void {
  try {
    (storage ?? window.localStorage).setItem(SIGNAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* Storage must never block navigation. */
  }
}
export function loadSignalState(storage?: StoragePort): SignalState {
  try {
    const source = storage ?? window.localStorage;
    const raw = source.getItem(SIGNAL_STORAGE_KEY);
    if (raw !== null) {
      const value = migrate(JSON.parse(raw));
      return valid(value) ? value : initialSignalState();
    }
    const old: unknown = JSON.parse(source.getItem(STUDIO_KEY) ?? 'null');
    let state = initialSignalState();
    if (
      record(old) &&
      old.version === 1 &&
      typeof old.activeProject === 'string' &&
      old.activeProject.length > 0 &&
      strings(old.recentProjects)
    ) {
      if (old.activeProject !== STUDIO_HOME)
        state = signalReducer(state, { type: 'open', backend: old.activeProject });
      state = {
        ...state,
        recentBackends: old.recentProjects.filter((path) => path !== STUDIO_HOME).slice(0, 8),
      };
    }
    saveSignalState(state, source);
    return state;
  } catch {
    return initialSignalState();
  }
}
