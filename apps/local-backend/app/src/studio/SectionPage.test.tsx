import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TeamApi } from '../api/team';
import { makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { SectionPage } from './SectionPage';
import type { SectionId } from './sections';

// Keep external requests pending to inspect each real page's first render.
const pending = () => new Promise<never>(() => undefined);
const team: TeamApi = {
  me: () =>
    Promise.resolve({
      publicOrigin: null,
      account: {
        id: 1,
        email: 'owner@example.com',
        name: 'Owner',
        owner: true,
        disabled: false,
        totp: false,
        recoveryCodesLeft: 0,
        invitePending: false,
        createdAt: '2026-01-01',
        lastLoginAt: null,
      },
      memberships: [],
    }),
  changePassword: pending,
  totpSetup: pending,
  totpEnable: pending,
  totpDisable: pending,
  newRecoveryCodes: pending,
  members: pending,
  invite: pending,
  setRole: pending,
  removeMember: pending,
  resetTotp: pending,
  resetLink: pending,
  accounts: pending,
  setDisabled: pending,
  apiKeys: pending,
  createApiKey: pending,
  revokeApiKey: pending,
  audit: pending,
};

describe('Section pages', () => {
  const pages: readonly [SectionId, string][] = [
    ['overview', 'Answering at https://localhost:8556'],
    ['endpoints', 'Loading the endpoints…'],
    ['data', 'Loading the collections…'],
    ['content', 'Loading the content…'],
    ['media', 'Media'],
    ['users', 'Search users'],
    ['traffic', 'Path contains'],
    ['inbox', 'Inbox'],
    ['settings', 'Loading the settings…'],
  ];
  it.each(pages)(
    'AC-1 %s renders its own real component without the legacy navigation',
    (section, content) => {
      const { container } = renderWithApi(
        <SectionPage section={section} backend={RUNNING} onOpen={() => undefined} />,
        makeApi({ admin: pending }),
      );
      expect(container).toHaveTextContent(content);
      expect(screen.queryByRole('tablist', { name: 'Backend sections' })).toBeNull();
      expect(container.querySelector('.project-view')).toBeNull();
    },
  );
  it('AC-2 Team uses its actual component and supplies the account role', async () => {
    renderWithApi(
      <SectionPage section="team" backend={RUNNING} onOpen={() => undefined} />,
      makeApi({ team, admin: pending }),
    );
    expect(await screen.findByRole('heading', { name: 'Team' })).toBeInTheDocument();
    expect(await screen.findByText('owner')).toBeInTheDocument();
  });
  it('AC-3 local backends cannot open Team by restoring a stale tab', () => {
    renderWithApi(
      <SectionPage section="team" backend={RUNNING} onOpen={() => undefined} />,
      makeApi(),
    );
    expect(screen.getByText(/requires administrator access/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Members' })).toBeNull();
  });
  it.each([
    'endpoints',
    'data',
    'content',
    'media',
    'users',
    'traffic',
    'inbox',
    'settings',
  ] as const)('AC-4 stopped %s explains the running requirement without mounting its page', (section) => {
    const api = makeApi();
    renderWithApi(
      <SectionPage section={section} backend={STOPPED} onOpen={() => undefined} />,
      api,
    );
    expect(screen.getByText('This page needs shop running.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
    expect(api.admin).not.toHaveBeenCalled();
  });
  it.each([
    ['requests', 'Requests', 'Request runner'],
    ['environments', 'Environments', 'Request runner'],
    ['runner', 'Runner', 'Request runner'],
    ['history', 'History', 'Request runner'],
    ['agent-activity', 'Agent activity', 'MCP server'],
    ['devices', 'Devices', 'Devices'],
    ['simulate', 'Simulate', 'Existing pages'],
    ['proxy', 'Proxy', 'Power features'],
    ['snapshots', 'Snapshots', 'Power features'],
    ['share', 'Share', 'Share links'],
    ['ai-mcp', 'AI & MCP', 'MCP server'],
  ] as const)('AC-5 upcoming %s renders a specific release explanation', (section, title, area) => {
    const api = makeApi();
    const { container } = renderWithApi(
      <SectionPage section={section} backend={STOPPED} onOpen={() => undefined} />,
      api,
    );
    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    expect(container).toHaveTextContent(`Release area:`);
    expect(container).toHaveTextContent(area);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(api.admin).not.toHaveBeenCalled();
  });
});
