import { describe, expect, it } from 'vitest';

import { agentSnippet, maskedSnippet } from './agentSnippets';
import { toolsForProfile, usedText } from './agentTools';
import { shellQuote } from './shell';
import { snippetFor } from './snippets';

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
    expect(agentSnippet('claude-code', connection)).toBe("claude mcp add mockyard-shop -e TEMPO_MCP_TOKEN=agt_x -- npx @rn-tempo/local-backend mcp '/work/my shop'");
    expect(agentSnippet('codex', connection)).toContain('env = { TEMPO_MCP_TOKEN = "agt_x" }');
    expect(JSON.parse(agentSnippet('cursor', connection))).toEqual({ mcpServers: { 'mockyard-shop': { command: 'npx', args: ['-y', '@rn-tempo/local-backend', 'mcp', '/work/my shop'], env: { TEMPO_MCP_TOKEN: 'agt_x' } } } });
    expect(agentSnippet('claude-code', { ...connection, token: '' })).not.toContain('TEMPO_MCP_TOKEN');
    expect(maskedSnippet('claude-code', connection)).not.toContain('agt_x');
  });

  it('AC-M19: a folder or name with shell syntax stays text in the claude and curl snippets', () => {
    const evil = ["/tmp/$(rm -rf ~)", '/tmp/`id`', "/tmp/it's", '/tmp/a b', '/tmp/$HOME;x'];
    for (const dir of evil) {
      const stdio = agentSnippet('claude-code', { backend: 'Shop', url: 'http://127.0.0.1:1/mcp', token: '', transport: 'stdio', dir });
      expect(stdio).toBe(`claude mcp add mockyard-shop -- npx @rn-tempo/local-backend mcp ${shellQuote(dir)}`);
      expect(stdio).not.toContain(`"${dir}"`);
    }
    expect(shellQuote("/tmp/it's")).toBe("'/tmp/it'\\''s'");
    expect(shellQuote('/tmp/$(rm -rf ~)')).toBe("'/tmp/$(rm -rf ~)'");
    expect(shellQuote('plain/path-1.2:x=y')).toBe('plain/path-1.2:x=y');
    const http = agentSnippet('claude-code', { backend: "Sh'op $(x)", url: 'http://127.0.0.1:1/mcp', token: 'a b$(y)' });
    expect(http).toContain("--header 'Authorization: Bearer a b$(y)'");
    expect(snippetFor('curl', 'http://localhost:8556', "/p/$(id) x's", false).blocks[0]?.code).toBe("curl 'http://localhost:8556/p/$(id) x'\\''s'");
    expect(snippetFor('curl', 'http://localhost:8556', '/p', false, "k'$(z)").blocks[0]?.code).toBe("curl -H 'x-tempo-access-key: k'\\''$(z)' http://localhost:8556/p");
  });
});
