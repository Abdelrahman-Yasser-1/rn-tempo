export const sectionText = {
  startTitle: 'Start the backend',
  startHint:
    'Start the backend to use this section. Start and stop controls are also available in Overview.',
  askAdmin: 'Ask an administrator to start the backend to use this section.',
  start: 'Start',
  unavailable: 'This section requires administrator access on a team server.',
  release: (area: string) => `Release area: ${area}.`,
};
export const upcomingSections = {
  requests: { text: 'Save and send requests to your backend.', area: 'E · Request runner' },
  environments: {
    text: 'Manage variables and addresses for each environment.',
    area: 'E · Request runner',
  },
  runner: { text: 'Run saved collections and inspect their results.', area: 'E · Request runner' },
  history: { text: 'Find and replay requests you have sent.', area: 'E · Request runner' },
  'agent-activity': {
    text: 'Review changes and requests made by connected AI agents.',
    area: 'G · MCP server',
  },
  devices: {
    text: 'Connect simulators, emulators and devices and check certificate trust.',
    area: 'F · Devices',
  },
  simulate: {
    text: 'Simulate latency, failures and network conditions.',
    area: 'D · Existing pages',
  },
  proxy: { text: 'Forward requests and record upstream responses.', area: 'H · Power features' },
  snapshots: {
    text: 'Save and restore a backend before making changes.',
    area: 'H · Power features',
  },
  share: { text: 'Share a backend with people outside your network.', area: 'I · Share links' },
  'ai-mcp': { text: 'Connect AI tools to your backend through MCP.', area: 'G · MCP server' },
} as const;
