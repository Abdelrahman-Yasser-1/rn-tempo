import type { TabLabels } from '../components';

export const projectTabLabels: TabLabels = {
  list: 'Project tabs',
  more: 'All project tabs',
  close: (title) => `Close ${title}`,
  menu: (title) => `Actions for ${title}`,
  closeTab: 'Close tab',
  closeShortcut: '⌘W',
  closeOthers: 'Close other tabs',
  closeAll: 'Close all tabs',
  pin: 'Pin tab',
  unpin: 'Unpin tab',
  pinnedReason: 'Home is always available',
  running: 'running',
  unsaved: 'Unsaved changes',
};
export const editorTabLabels: TabLabels = {
  ...projectTabLabels,
  list: 'Workbench tabs',
  more: 'All workbench tabs',
  pinnedReason: 'Select a section to reopen it',
};
export const copy = {
  soon: 'soon',
  later: 'Coming in a later release.',
  shareReason: 'Share is coming in a later release.',
  noBackends:
    'No backends yet. Choose New backend to make one, or Open backend to use a folder you have.',
  homeText:
    'Open a project to work with its backend. The full Home screen is coming in the next update.',
};

export const titleBarText = {
  home: 'Home',
  plus: 'Open project or create new',
  projects: 'Projects',
  newProject: 'New project',
  openProject: 'Open project…',
  running: (count: number) => `Running · ${count}`,
  manager: 'Running projects',
  noRunning: 'No running projects',
  startHint: 'Open a project and choose Start to run its backend.',
  noPort: 'Port unavailable',
  stop: 'Stop',
  stopAll: 'Stop all',
  stopProject: (name: string) => `Stop ${name}`,
};
export const headerText = {
  history: 'Workbench history',
  back: 'Back',
  forward: 'Forward',
  switcher: 'Project switcher',
  home: 'Home',
  start: 'Start',
  stop: 'Stop',
  startProject: 'Start project',
  stopProject: 'Stop project',
  search: 'Search',
  share: 'Share',
  notifications: 'Notifications',
  noNotifications: 'No notifications',
  notificationHint: 'Project notifications will appear here.',
  theme: 'Appearance',
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};
export const sidebarText = {
  navigation: 'Project navigation',
  sections: 'Project sections',
  actions: 'Section actions',
  actionsFor: (label: string) => `Actions for ${label}`,
  open: (label: string) => `Open ${label}`,
};
export const footerText = {
  drawers: 'Drawer panels',
  statuses: ['CA', 'Proxy', 'Share', 'MCP'],
  notSetUp: (name: string) => `${name}: not set up`,
  layout: 'Layout',
  sidebarToggle: 'Toggle sidebar',
  sidebar: 'Sidebar',
  drawerToggle: 'Toggle drawer',
  drawer: 'Drawer',
  rightToggle: 'Toggle right bar',
  context: 'Context',
  bottomDrawer: 'Bottom drawer',
  closeDrawer: 'Close drawer',
};
export const rightBarText = {
  context: 'Project context',
  state: 'State',
  publicApi: 'Public API',
  start: 'Start',
  stop: 'Stop',
  panels: 'Context panels',
  project: 'Project',
  path: 'Path',
  url: 'URL',
  notRunning: 'Not running',
};
export const workbenchText = {
  environment: 'Environment',
  emptyTitle: 'No open workbench tabs',
  emptyText: 'Choose a section in the sidebar to open it.',
};
export const studioText = {
  notices: 'Studio notices',
  dismiss: 'Dismiss notice',
  searchSoon: 'Search is coming in a later release.',
  loading: 'Loading project',
  unavailable: 'Project unavailable',
  openHint: 'Open a project from Home to continue.',
  home: 'Home',
  contextWidth: 'Workbench and context width',
  sidebarWidth: 'Sidebar width',
  drawerHeight: 'Drawer height',
  banner: 'Studio',
  settings: 'Settings',
  projectSettings: 'Project settings',
  signOut: 'Sign out',
  account: (email: string) => `Account (${email})`,
};
