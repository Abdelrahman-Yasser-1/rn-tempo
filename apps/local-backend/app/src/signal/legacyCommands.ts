// C11 replaces these command destinations; retain their IDs and order until then.
// A web backend may itself be named home; preserve the existing sentinel.
export const HOME = 'studio://home';
export const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'endpoints', label: 'Endpoints' },
  { id: 'data', label: 'Data' },
  { id: 'content', label: 'Content' },
  { id: 'media', label: 'Media' },
  { id: 'users', label: 'Users' },
  { id: 'requests', label: 'Requests' },
  { id: 'environments', label: 'Environments' },
  { id: 'runner', label: 'Runner' },
  { id: 'history', label: 'History' },
  { id: 'traffic', label: 'Traffic' },
  { id: 'inbox', label: 'Inbox' },
  { id: 'agent-activity', label: 'Agent activity' },
  { id: 'devices', label: 'Devices' },
  { id: 'simulate', label: 'Simulate' },
  { id: 'proxy', label: 'Proxy' },
  { id: 'snapshots', label: 'Snapshots' },
  { id: 'share', label: 'Share' },
  { id: 'ai-mcp', label: 'AI & MCP' },
  { id: 'settings', label: 'Settings' },
  { id: 'team', label: 'Team' },
] as const;
export type SectionId = (typeof SECTIONS)[number]['id'];
