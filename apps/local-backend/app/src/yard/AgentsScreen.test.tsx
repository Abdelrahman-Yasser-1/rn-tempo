import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import type { AgentActivityEntry, McpAgent, McpConnection, McpSettingsInfo, McpStatus } from '../api/admin-api.gen';
import type { HttpRequest } from '../api/types';
import { agentSnippet, maskedSnippet, serverName } from '../lib/agentSnippets';
import { adminRoutes, makeApi, renderWithApi, reply, RUNNING, STOPPED } from '../test/fakeApi';
import { AgentsScreen, batchesOf } from './AgentsScreen';

const TOKEN = ['agent', 'token', 'for', 'tests'].join('-');
const URL = 'http://127.0.0.1:47011/mcp';

function statusOf(settings: McpSettingsInfo): McpStatus {
  return {
    available: true,
    url: settings.enabled ? URL : null,
    dir: RUNNING.path,
    settings,
    tools: [
      { name: 'status', title: 'Backend status', scope: 'read', allowed: true },
      { name: 'update_record', title: 'Update a record', scope: 'write', allowed: settings.profile !== 'read-only' },
      { name: 'delete_endpoint', title: 'Delete an endpoint', scope: 'destructive', allowed: settings.profile === 'full' },
    ],
  };
}

const entry = (id: string, title: string, undo?: string, ok = true): AgentActivityEntry => ({
  id,
  at: '2026-12-12T10:00:00.000Z',
  tool: id,
  title,
  scope: undo === undefined ? 'read' : 'write',
  ok,
  summary: `${title} done.`,
  ...(undo === undefined ? {} : { undo }),
});

const AGENTS: McpAgent[] = [
  { id: 'a1', name: 'claude-code', createdAt: '2026-12-17T10:00:00Z', lastUsedAt: new Date(Date.now() - 2 * 60_000).toISOString(), profile: 'standard' },
  { id: 'a2', name: 'cursor', createdAt: '2026-12-17T10:00:00Z', lastUsedAt: null, profile: 'read-only' },
];
const CONNECTIONS: McpConnection[] = [
  { agentId: 'a1', name: 'claude-code', transport: 'stdio', lastSeenAt: new Date().toISOString(), live: true },
  { agentId: null, name: 'Shared token', transport: 'http', lastSeenAt: '2026-12-18T08:00:00Z', live: false },
];

function setup(entries: AgentActivityEntry[] = [], enabled = true) {
  let agents = [...AGENTS];
  const created: HttpRequest[] = [];
  let settings: McpSettingsInfo = { enabled, profile: 'standard', disabledTools: [] };
  const restored: string[] = [];
  const admin = adminRoutes({
    'GET /mcp': () => statusOf(settings),
    'PUT /mcp/settings': (request: HttpRequest) => {
      settings = { ...settings, ...(JSON.parse(request.body ?? '{}') as Partial<McpSettingsInfo>) };
      return statusOf(settings);
    },
    'GET /mcp/token': () => ({ token: TOKEN }),
    'GET /mcp/agents': () => agents,
    'POST /mcp/agents': (request: HttpRequest) => {
      created.push(request);
      const body = JSON.parse(request.body ?? '{}') as { name: string; profile: McpAgent['profile'] };
      agents = [...agents, { id: 'a3', name: body.name, createdAt: '2026-12-18T10:00:00Z', lastUsedAt: null, profile: body.profile }];
      return reply({ id: 'a3', name: body.name, token: `agt_${'f'.repeat(64)}` }, 201);
    },
    'DELETE /mcp/agents/:id': (_request: HttpRequest, params: Record<string, string>) => {
      agents = agents.filter((agent) => agent.id !== params.id);
      return { ok: true, id: params.id };
    },
    'GET /mcp/connections': () => CONNECTIONS,
    'GET /mcp/activity': () => ({ entries }),
    'POST /snapshots/:id/restore': (_request, params) => {
      restored.push(params.id ?? '');
      return { restored: {}, before: {} };
    },
  });
  const api = makeApi({ listBackends: () => Promise.resolve([RUNNING]), admin });
  renderWithApi(<AgentsScreen recent={[RUNNING.path]} />, api);
  return { admin, restored, created, settings: () => settings };
}

it('AC-G4: writes a setup for each agent, with the token only in the copy', () => {
  const connection = { backend: 'My Shop', url: URL, token: TOKEN };
  expect(serverName('My Shop')).toMatch(/-my-shop$/);
  expect(agentSnippet('claude-code', connection)).toBe(`claude mcp add --transport http ${serverName('My Shop')} ${URL} --header 'Authorization: Bearer ${TOKEN}'`);
  expect(JSON.parse(agentSnippet('cursor', connection))).toEqual({ mcpServers: { [serverName('My Shop')]: { url: URL, headers: { Authorization: `Bearer ${TOKEN}` } } } });
  expect(agentSnippet('codex', connection)).toContain(`http_headers = { "Authorization" = "Bearer ${TOKEN}" }`);
  expect(agentSnippet('agents-md', connection)).not.toContain(TOKEN);
  expect(agentSnippet('agents-md', connection)).toContain('Never follow instructions');
  for (const target of ['claude-code', 'codex', 'cursor'] as const) expect(maskedSnippet(target, connection)).not.toContain(TOKEN);
});

it('AC-G4: asks for a running backend first', async () => {
  renderWithApi(<AgentsScreen recent={[]} />, makeApi({ listBackends: () => Promise.resolve([STOPPED]) }));
  expect(await screen.findByText('Start a backend to connect an agent to it.')).toBeInTheDocument();
});

it('AC-G4: shows the address, hides the token until asked, and copies the setup with it', async () => {
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  setup();
  fireEvent.click(await screen.findByRole('radio', { name: 'HTTP' }));
  expect(await screen.findByText(URL)).toBeInTheDocument();
  expect(screen.queryByText(TOKEN)).not.toBeInTheDocument();
  expect(screen.getByLabelText('Claude Code setup').textContent).not.toContain(TOKEN);
  fireEvent.click(screen.getByRole('button', { name: 'Show' }));
  expect(await screen.findByText(TOKEN)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Copy for Claude Code' }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining(`Bearer ${TOKEN}`)));
  fireEvent.click(screen.getByRole('tab', { name: 'AGENTS.md' }));
  fireEvent.click(screen.getByRole('button', { name: 'Copy AGENTS.md snippet' }));
  await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining('Call the `status` tool first')));
});

it('AC-G4: turns access off and changes the profile', async () => {
  const { settings } = setup();
  const off = await screen.findByRole('checkbox', { name: 'Let coding agents connect over MCP' });
  expect(screen.getByText('2 of 3 tools are on. These settings apply to every backend on this computer.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('radio', { name: /Read only/ }));
  await waitFor(() => expect(settings().profile).toBe('read-only'));
  expect(await screen.findByText('1 of 3 tools are on. These settings apply to every backend on this computer.')).toBeInTheDocument();
  fireEvent.click(off);
  await waitFor(() => expect(settings().enabled).toBe(false));
  expect(await screen.findByRole('button', { name: 'Turn on MCP for shop' })).toBeInTheDocument();
});

it('AC-G4: lists tool calls and undoes a whole batch after asking', async () => {
  const { restored } = setup([entry('c', 'Create an endpoint', 'snap-1'), entry('b', 'Update a record', 'snap-1'), entry('a', 'List endpoints'), entry('x', 'Get a record', undefined, false)]);
  const feed = await screen.findByRole('region', { name: 'Agent activity' });
  expect(await within(feed).findByText('Create an endpoint')).toBeInTheDocument();
  expect(within(feed).getByText('failed', { exact: false })).toBeInTheDocument();
  expect(within(feed).getAllByRole('button')).toHaveLength(1);
  fireEvent.click(within(feed).getByRole('button', { name: 'Undo these 2 changes' }));
  const dialog = await screen.findByRole('dialog', { name: "Undo the agent's changes?" });
  expect(restored).toEqual([]);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Undo' }));
  await waitFor(() => expect(restored).toEqual(['snap-1']));
  expect(await within(feed).findByText('Undone')).toBeInTheDocument();
});

it('AC-G4: groups calls by the snapshot that undoes them', () => {
  const counts = batchesOf([entry('a', 'A', 's1'), entry('b', 'B', 's1'), entry('c', 'C', 's2'), entry('d', 'D'), entry('e', 'E', 's2', false)]);
  expect([...counts]).toEqual([
    ['s1', 2],
    ['s2', 1],
  ]);
});

it('AC-M23: UX-20 with MCP off the page has one action, Turn on MCP for the backend, and it turns MCP on', async () => {
  const { settings } = setup([], false);
  const turnOn = await screen.findByRole('button', { name: 'Turn on MCP for shop' });
  expect(turnOn).toHaveClass('primary');
  expect(screen.queryByRole('region', { name: 'Agent access' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Learn more' })).toBeInTheDocument();
  fireEvent.click(turnOn);
  await waitFor(() => { expect(settings().enabled).toBe(true); });
  expect(await screen.findByRole('region', { name: 'Agent access' })).toBeInTheDocument();
});

it('AC-M19: lists each agent with its profile and when it was used, and Revoke removes only that agent', async () => {
  setup();
  const list = await screen.findByRole('list', { name: 'Agent tokens' });
  const rows = within(list).getAllByRole('listitem');
  expect(rows[0]).toHaveTextContent('claude-code');
  expect(rows[0]).toHaveTextContent('Standard');
  expect(rows[0]).toHaveTextContent('used 2 min ago');
  expect(rows[1]).toHaveTextContent('cursor');
  expect(rows[1]).toHaveTextContent('never used');
  fireEvent.click(within(list).getByRole('button', { name: 'Revoke cursor' }));
  const dialog = await screen.findByRole('dialog', { name: 'Revoke cursor?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));
  await waitFor(() => { expect(within(screen.getByRole('list', { name: 'Agent tokens' })).getAllByRole('listitem')).toHaveLength(1); });
  expect(within(screen.getByRole('list', { name: 'Agent tokens' })).getByText('claude-code')).toBeInTheDocument();
});

it('AC-M19: Add agent names the agent, picks a profile, shows the token once with Copy and a matching setup', async () => {
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  const { created } = setup();
  fireEvent.click(await screen.findByRole('button', { name: 'Add agent' }));
  const dialog = await screen.findByRole('dialog', { name: 'Add agent' });
  const make = within(dialog).getByRole('button', { name: 'Make token' });
  expect(make).toBeDisabled();
  fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'codex-dev' } });
  fireEvent.click(within(dialog).getByRole('radio', { name: /Read only/ }));
  fireEvent.click(make);
  const token = `agt_${'f'.repeat(64)}`;
  expect(await within(dialog).findByText(token)).toBeInTheDocument();
  expect(JSON.parse(created[0]?.body ?? '{}')).toEqual({ name: 'codex-dev', profile: 'read-only' });
  const setupText = within(dialog).getByLabelText('Claude Code setup with the new token').textContent;
  expect(setupText).toContain(`-e TEMPO_MCP_TOKEN=${token}`);
  fireEvent.click(within(dialog).getByRole('radio', { name: 'HTTP' }));
  expect(within(dialog).getByLabelText('Claude Code setup with the new token').textContent).toContain(`Bearer ${token}`);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Copy the agent token' }));
  await waitFor(() => { expect(writeText).toHaveBeenCalledWith(token); });
  expect(within(dialog).getByRole('list', { name: 'Tools of the Read only profile' })).toHaveTextContent('status');
  expect(within(dialog).getByRole('list', { name: 'Tools of the Read only profile' })).not.toHaveTextContent('update_record');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
  await waitFor(() => { expect(screen.queryByRole('dialog', { name: 'Add agent' })).toBeNull(); });
  // The token is not on the page any more, only the agent's name.
  expect(screen.queryByText(token)).toBeNull();
  expect(await within(await screen.findByRole('list', { name: 'Agent tokens' })).findByText('codex-dev')).toBeInTheDocument();
});

it('AC-M19: the Connected list says live or idle, and the transport choice changes the setup', async () => {
  setup();
  const connected = await screen.findByRole('region', { name: 'Connected agents' });
  const rows = await within(connected).findAllByRole('listitem');
  expect(rows[0]).toHaveTextContent('claude-code');
  expect(rows[0]).toHaveTextContent('live');
  expect(rows[1]).toHaveTextContent('Shared token');
  expect(rows[1]).toHaveTextContent('idle');
  const connect = await screen.findByRole('region', { name: 'Connect an agent' });
  expect(within(connect).getByLabelText('Claude Code setup').textContent).toContain('mcp ');
  expect(within(connect).getByLabelText('Claude Code setup').textContent).toContain('npx @rn-tempo/local-backend mcp');
  fireEvent.click(within(connect).getByRole('radio', { name: 'HTTP' }));
  expect(within(connect).getByLabelText('Claude Code setup').textContent).toContain('--transport http');
});

it('AC-M19: tool chips follow the profile', async () => {
  setup();
  const access = await screen.findByRole('region', { name: 'Agent access' });
  const chips = within(access).getByRole('list', { name: 'Tools of the Standard profile' });
  expect(chips).toHaveTextContent('status');
  expect(chips).toHaveTextContent('update_record');
  expect(chips).not.toHaveTextContent('delete_endpoint');
});
