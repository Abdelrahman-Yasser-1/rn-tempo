import { BANDS, isSectionId } from './sections';
import type { Band, SectionId } from './sections';

// A web backend may itself be named home; this sentinel cannot be a backend path.
export const HOME = 'studio://home';
export const RIGHT_PANELS = ['Info', 'Code', 'Variables', 'Docs', 'Agent'] as const;
export const DRAWERS = ['Console', 'Runner', 'Cookies', 'Vault', 'Trash'] as const;
export type RightPanel = (typeof RIGHT_PANELS)[number];
export type Drawer = (typeof DRAWERS)[number];
export type Sizes = Readonly<{ sidebar: number; workbench: number; drawer: number }>;
export type ProjectUI = Readonly<{
  tabs: readonly SectionId[];
  previews?: readonly SectionId[];
  section: SectionId | null;
  history: readonly SectionId[];
  historyIndex: number;
  environment: string;
  rightPanel: RightPanel;
  drawer: Drawer | null;
  sidebarVisible: boolean;
  rightVisible: boolean;
  collapsedBands: readonly Band[];
  sizes: Sizes;
}>;
export type StudioState = Readonly<{
  version: 1;
  recentProjects: readonly string[];
  openProjects: readonly string[];
  activeProject: string;
  projects: Readonly<Record<string, ProjectUI>>;
}>;
export const initialProjectState = (): ProjectUI => ({
  tabs: ['overview'],
  previews: [],
  section: 'overview',
  history: ['overview'],
  historyIndex: 0,
  environment: 'Local',
  rightPanel: 'Info',
  drawer: null,
  sidebarVisible: true,
  rightVisible: false,
  collapsedBands: [],
  sizes: { sidebar: 18, workbench: 78, drawer: 72 },
});
export const initialStudioState = (): StudioState => ({
  version: 1,
  recentProjects: [],
  openProjects: [HOME],
  activeProject: HOME,
  projects: {},
});
export type ProjectAction =
  | { type: 'open'; path: string }
  | { type: 'activate'; path: string }
  | { type: 'remove'; ids: readonly string[] }
  | { type: 'close'; ids: readonly string[] }
  | { type: 'reorderProjects'; ids: readonly string[] }
  | { type: 'permanent'; path: string; section: SectionId }
  | { type: 'section'; path: string; section: SectionId }
  | { type: 'closeTabs'; path: string; ids: readonly string[] }
  | { type: 'reorderTabs'; path: string; ids: readonly string[] }
  | { type: 'history'; path: string; delta: -1 | 1 }
  | { type: 'environment'; path: string; value: string }
  | { type: 'rightPanel'; path: string; value: RightPanel }
  | { type: 'drawer'; path: string; value: Drawer }
  | { type: 'toggle'; path: string; panel: 'sidebar' | 'right' | 'drawer' }
  | { type: 'band'; path: string; band: Band }
  | { type: 'size'; path: string; panel: keyof Sizes; value: number };
const bounds = { sidebar: [12, 40], workbench: [50, 90], drawer: [35, 90] } as const;
function sizeValue(panel: keyof Sizes, value: number): number {
  const [min, max] = bounds[panel];
  return Math.max(
    min,
    Math.min(max, Number.isFinite(value) ? value : initialProjectState().sizes[panel]),
  );
}
function ordered<T extends string>(old: readonly T[], ids: readonly string[]): T[] {
  return [...new Set([...ids.filter((id): id is T => old.includes(id as T)), ...old])];
}
function visit(project: ProjectUI, section: SectionId): ProjectUI {
  if (project.section === section) return project;
  const history = [...project.history.slice(0, project.historyIndex + 1), section];
  return {
    ...project,
    tabs: [...new Set([...project.tabs, section])],
    previews: project.tabs.includes(section)
      ? project.previews
      : [...(project.previews ?? []), section],
    section,
    history,
    historyIndex: history.length - 1,
  };
}
function reduceProject(
  project: ProjectUI,
  action: Exclude<
    ProjectAction,
    { type: 'open' | 'activate' | 'close' | 'remove' | 'reorderProjects' }
  >,
): ProjectUI {
  switch (action.type) {
    case 'permanent':
      return {
        ...project,
        previews: (project.previews ?? []).filter((id) => id !== action.section),
      };
    case 'section':
      return visit(project, action.section);
    case 'closeTabs': {
      const tabs = project.tabs.filter((id) => !action.ids.includes(id));
      const remainingHistory = project.history.filter((id) => tabs.includes(id));
      const section =
        project.section && tabs.includes(project.section)
          ? project.section
          : (project.history
              .slice(0, project.historyIndex + 1)
              .findLast((id) => tabs.includes(id)) ??
            remainingHistory.at(-1) ??
            tabs.at(-1) ??
            null);
      const history =
        section && !remainingHistory.includes(section)
          ? [...remainingHistory, section]
          : remainingHistory;
      return {
        ...project,
        tabs,
        previews: (project.previews ?? []).filter((id) => tabs.includes(id)),
        section,
        history,
        historyIndex: section ? history.lastIndexOf(section) : -1,
      };
    }
    case 'reorderTabs':
      return { ...project, tabs: ordered(project.tabs, action.ids) };
    case 'history': {
      const index = project.historyIndex + action.delta;
      const section = project.history[index];
      return section ? { ...project, section, historyIndex: index } : project;
    }
    case 'environment':
      return { ...project, environment: action.value };
    case 'rightPanel':
      return { ...project, rightPanel: action.value };
    case 'drawer':
      return { ...project, drawer: project.drawer === action.value ? null : action.value };
    case 'toggle':
      if (action.panel === 'drawer')
        return { ...project, drawer: project.drawer ? null : 'Console' };
      return action.panel === 'sidebar'
        ? { ...project, sidebarVisible: !project.sidebarVisible }
        : { ...project, rightVisible: !project.rightVisible };
    case 'band':
      return {
        ...project,
        collapsedBands: project.collapsedBands.includes(action.band)
          ? project.collapsedBands.filter((band) => band !== action.band)
          : [...project.collapsedBands, action.band],
      };
    case 'size':
      return {
        ...project,
        sizes: { ...project.sizes, [action.panel]: sizeValue(action.panel, action.value) },
      };
  }
}
/** UI-only reducer: closing a tab never changes engine state or deletes a project. */
export function projectReducer(state: StudioState, action: ProjectAction): StudioState {
  switch (action.type) {
    case 'open':
      if (action.path === HOME) return { ...state, activeProject: HOME };
      return {
        ...state,
        activeProject: action.path,
        recentProjects: [
          action.path,
          ...state.recentProjects.filter((path) => path !== action.path),
        ].slice(0, 8),
        openProjects: [...new Set([...state.openProjects, action.path])],
        projects: {
          ...state.projects,
          [action.path]: Object.hasOwn(state.projects, action.path)
            ? (state.projects[action.path] ?? initialProjectState())
            : initialProjectState(),
        },
      };
    case 'remove': {
      const closed = projectReducer(state, { type: 'close', ids: action.ids });
      return {
        ...closed,
        recentProjects: state.recentProjects.filter((path) => !action.ids.includes(path)),
        projects: Object.fromEntries(
          Object.entries(state.projects).filter(([path]) => !action.ids.includes(path)),
        ),
      };
    }
    case 'activate':
      return state.openProjects.includes(action.path)
        ? {
            ...state,
            activeProject: action.path,
            recentProjects:
              action.path === HOME
                ? state.recentProjects
                : [
                    action.path,
                    ...state.recentProjects.filter((path) => path !== action.path),
                  ].slice(0, 8),
          }
        : state;
    case 'close': {
      const openProjects = state.openProjects.filter(
        (id) => id === HOME || !action.ids.includes(id),
      );
      const previous = state.openProjects.indexOf(state.activeProject);
      return {
        ...state,
        openProjects,
        activeProject: openProjects.includes(state.activeProject)
          ? state.activeProject
          : (openProjects[Math.max(0, previous - 1)] ?? HOME),
      };
    }
    case 'reorderProjects':
      return {
        ...state,
        openProjects: [
          HOME,
          ...ordered(state.openProjects, action.ids).filter((id) => id !== HOME),
        ],
      };
    default: {
      const project = Object.hasOwn(state.projects, action.path)
        ? state.projects[action.path]
        : undefined;
      return project
        ? {
            ...state,
            projects: { ...state.projects, [action.path]: reduceProject(project, action) },
          }
        : state;
    }
  }
}

export type ProjectPersistence = Readonly<{
  load: () => unknown;
  save: (state: StudioState) => void;
}>;
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;
export const STUDIO_STORAGE_KEY = 'studio.ui.v1';
export function createStoragePersistence(
  storage: () => StoragePort = () => window.localStorage,
): ProjectPersistence {
  return {
    load: () => {
      try {
        const value = storage().getItem(STUDIO_STORAGE_KEY);
        return value ? (JSON.parse(value) as unknown) : null;
      } catch {
        return null;
      }
    },
    save: (state) => {
      try {
        storage().setItem(STUDIO_STORAGE_KEY, JSON.stringify(state));
      } catch {
        /* Private mode and full disks must not prevent editing. */
      }
    },
  };
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function validProject(value: unknown): value is ProjectUI {
  if (!record(value) || !record(value.sizes)) return false;
  return (
    (value.previews === undefined ||
      (Array.isArray(value.previews) &&
        value.previews.every(
          (id: unknown) => isSectionId(id) && Array.isArray(value.tabs) && value.tabs.includes(id),
        ))) &&
    Array.isArray(value.tabs) &&
    value.tabs.every(isSectionId) &&
    new Set(value.tabs).size === value.tabs.length &&
    (value.section === null
      ? value.tabs.length === 0
      : isSectionId(value.section) && value.tabs.includes(value.section)) &&
    Array.isArray(value.history) &&
    value.history.every(
      (id: unknown) => isSectionId(id) && (value.tabs as unknown[]).includes(id),
    ) &&
    typeof value.historyIndex === 'number' &&
    Number.isInteger(value.historyIndex) &&
    (value.section === null
      ? value.historyIndex === -1
      : value.history[value.historyIndex] === value.section) &&
    typeof value.environment === 'string' &&
    RIGHT_PANELS.some((panel) => panel === value.rightPanel) &&
    (value.drawer === null || DRAWERS.some((panel) => panel === value.drawer)) &&
    typeof value.sidebarVisible === 'boolean' &&
    typeof value.rightVisible === 'boolean' &&
    Array.isArray(value.collapsedBands) &&
    value.collapsedBands.every((band: unknown) => BANDS.some((item) => item === band)) &&
    Object.entries(bounds).every(([panel, [min, max]]) => {
      const size: unknown = (value.sizes as Record<string, unknown>)[panel];
      return typeof size === 'number' && Number.isFinite(size) && size >= min && size <= max;
    })
  );
}
export function loadStudioState(persistence: ProjectPersistence): StudioState {
  try {
    const value = persistence.load();
    if (
      !record(value) ||
      value.version !== 1 ||
      !Array.isArray(value.openProjects) ||
      !record(value.projects)
    )
      return initialStudioState();
    const projects = value.projects;
    if (
      !Object.values(projects).every(validProject) ||
      !value.openProjects.every(
        (path: unknown) =>
          typeof path === 'string' && (path === HOME || Object.hasOwn(projects, path)),
      ) ||
      value.openProjects[0] !== HOME ||
      new Set(value.openProjects).size !== value.openProjects.length ||
      typeof value.activeProject !== 'string' ||
      !value.openProjects.includes(value.activeProject)
    )
      return initialStudioState();
    const recent = value.recentProjects;
    if (
      recent !== undefined &&
      (!Array.isArray(recent) ||
        recent.some((path: unknown) => typeof path !== 'string' || path === HOME))
    )
      return initialStudioState();
    return {
      ...(value as StudioState),
      recentProjects: [...new Set((recent ?? []) as string[])].slice(0, 8),
    };
  } catch {
    return initialStudioState();
  }
}
