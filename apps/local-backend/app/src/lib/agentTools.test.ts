import { describe, expect, it } from 'vitest';

import { agentSnippet, maskedSnippet } from './agentSnippets';
import { toolsForProfile, usedText } from './agentTools';

describe('agent tools and tokens (T17.M19)', () => {
  it('AC-M19: each profile gives the scopes the engine gives it', () => {
    const tools = [
      { name: 'a', scope: 'read' as const },
      { name: 'b', scope: 'write' as const },
      { name: 'c', scope: 'destructive' as const },
      { name: 'd', scope: 'handlers' as const },
    ];
    expect(toolsForProfile('read-only', tools).map((tool) => tool.name)).toEqual(['a']);
    expect(toolsForProfile('standard', tools).map((tool) => tool.name)).toEqual(['a', 'b']);
    expect(toolsForProfile('full', tools).map((tool) => tool.name)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('AC-M19: says when a token was used', () => {
    const now = new Date('2026-12-18T12:00:00Z');
    expect(usedText(null, now)).toBe('never used');
    expect(usedText('2026-12-18T11:59:40Z', now)).toBe('used just now');
    expect(usedText('2026-12-18T11:58:00Z', now)).toBe('used 2 min ago');
    expect(usedText('2026-12-18T09:00:00Z', now)).toBe('used 3 h ago');
    expect(usedText('2026-12-16T12:00:00Z', now)).toBe('used 2 days ago');
  });

  it('AC-M19: stdio snippets start the mcp command, and carry the agent token only in the environment', () => {
    const connection = { backend: 'Shop', url: 'http://127.0.0.1:1/mcp', token: 'agt_x', transport: 'stdio' as const, dir: '/work/my shop' };
    expect(agentSnippet('claude-code', connection)).toBe('claude mcp add mockyard-shop -e TEMPO_MCP_TOKEN=agt_x -- npx @rn-tempo/local-backend mcp "/work/my shop"');
    expect(agentSnippet('codex', connection)).toContain('env = { TEMPO_MCP_TOKEN = "agt_x" }');
    expect(JSON.parse(agentSnippet('cursor', connection))).toEqual({ mcpServers: { 'mockyard-shop': { command: 'npx', args: ['-y', '@rn-tempo/local-backend', 'mcp', '/work/my shop'], env: { TEMPO_MCP_TOKEN: 'agt_x' } } } });
    expect(agentSnippet('claude-code', { ...connection, token: '' })).not.toContain('TEMPO_MCP_TOKEN');
    expect(maskedSnippet('claude-code', connection)).not.toContain('agt_x');
  });
});
