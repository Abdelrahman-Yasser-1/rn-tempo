import type { TabName } from '../shell/BackendView';

export const BANDS = ['Build', 'Test', 'Observe', 'System'] as const;
export type Band = (typeof BANDS)[number];
export const SECTIONS = [
  { id: 'overview', label: 'Overview', band: null, oldTab: 'Dashboard', icon: 'layers' },
  { id: 'endpoints', label: 'Endpoints', band: 'Build', oldTab: 'Endpoints', icon: 'endpoints' },
  { id: 'data', label: 'Data', band: 'Build', oldTab: 'Data', icon: 'data' },
  { id: 'content', label: 'Content', band: 'Build', oldTab: 'Content', icon: 'file' },
  { id: 'media', label: 'Media', band: 'Build', oldTab: 'Media', icon: 'media' },
  { id: 'users', label: 'Users', band: 'Build', oldTab: 'Users', icon: 'user' },
  { id: 'requests', label: 'Requests', band: 'Test', oldTab: null, icon: 'file' },
  { id: 'environments', label: 'Environments', band: 'Test', oldTab: null, icon: 'sliders' },
  { id: 'runner', label: 'Runner', band: 'Test', oldTab: null, icon: 'play' },
  { id: 'history', label: 'History', band: 'Test', oldTab: null, icon: 'history' },
  { id: 'traffic', label: 'Traffic', band: 'Observe', oldTab: 'Logs', icon: 'traffic' },
  { id: 'inbox', label: 'Inbox', band: 'Observe', oldTab: 'Inbox', icon: 'inbox' },
  { id: 'agent-activity', label: 'Agent activity', band: 'Observe', oldTab: null, icon: 'agent' },
  { id: 'devices', label: 'Devices', band: 'System', oldTab: null, icon: 'device' },
  { id: 'simulate', label: 'Simulate', band: 'System', oldTab: null, icon: 'sliders' },
  { id: 'proxy', label: 'Proxy', band: 'System', oldTab: null, icon: 'traffic' },
  { id: 'snapshots', label: 'Snapshots', band: 'System', oldTab: null, icon: 'layers' },
  { id: 'share', label: 'Share', band: 'System', oldTab: null, icon: 'share' },
  { id: 'ai-mcp', label: 'AI & MCP', band: 'System', oldTab: null, icon: 'agent' },
  { id: 'settings', label: 'Settings', band: 'System', oldTab: 'Settings', icon: 'sliders' },
  { id: 'team', label: 'Team', band: 'System', oldTab: 'Team', icon: 'user' },
] as const satisfies readonly {
  id: string;
  label: string;
  band: Band | null;
  oldTab: TabName | null;
  icon: string;
}[];
export type SectionId = (typeof SECTIONS)[number]['id'];
export const isSectionId = (value: unknown): value is SectionId =>
  SECTIONS.some((section) => section.id === value);
export const sectionById = (id: SectionId) =>
  SECTIONS.find((section) => section.id === id) ?? SECTIONS[0];
