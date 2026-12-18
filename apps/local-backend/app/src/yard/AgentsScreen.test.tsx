import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import type { AgentActivityEntry, McpSettingsInfo, McpStatus } from '../api/admin-api.gen';
import type { HttpRequest } from '../api/types';
import { agentSnippet, maskedSnippet, serverName } from '../lib/agentSnippets';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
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

function setup(entries: AgentActivityEntry[] = [], enabled = true) {
  let settings: McpSettingsInfo = { enabled, profile: 'standard', disabledTools: [] };
  const restored: string[] = [];
  const admin = adminRoutes({
    'GET /mcp': () => statusOf(settings),
    'PUT /mcp/settings': (request: HttpRequest) => {
      settings = { ...settings, ...(JSON.parse(request.body ?? '{}') as Partial<McpSettingsInfo>) };
      return statusOf(settings);
    },
    'GET /mcp/token': () => ({ token: TOKEN }),
    'GET /mcp/activity': () => ({ entries }),
    'POST /snapshots/:id/restore': (_request, params) => {
      restored.push(params.id ?? '');
      return { restored: {}, before: {} };
    },
  });
  const api = makeApi({ listBackends: () => Promise.resolve([RUNNING]), admin });
  renderWithApi(<AgentsScreen recent={[RUNNING.path]} />, api);
  return { admin, restored, settings: () => settings };
}

it('AC-G4: writes a setup for each agent, with the token only in the copy', () => {
  const connection = { backend: 'My Shop', url: URL, token: TOKEN };
  expect(serverName('My Shop')).toMatch(/-my-shop$/);
  expect(agentSnippet('claude-code', connection)).toBe(`claude mcp add --transport http ${serverName('My Shop')} ${URL} --header "Authorization: Bearer ${TOKEN}"`);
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
