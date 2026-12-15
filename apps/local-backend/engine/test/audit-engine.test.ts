import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { allows, permissionsFromSettings, readMcpSettings, SETTINGS_FILE } from '../src/mcp/permissions.ts';
import { tempDir } from './helpers.ts';
import { context, fixture } from './wp1-helpers.ts';

it('AC-M22: suggests basePath only when the prefixed route matches', async () => {
  const backend = fixture({ name: 'prefix', basePath: '/api/v1', endpoints: [{ id: 'list', type: 'static', method: 'GET', path: '/items', body: [] }] });
  try {
    const reply = await backend.engine.handle(context('/items'));
    expect(reply.status).toBe(404);
    expect(reply.body).toMatchObject({ hint: 'Did you mean /api/v1/items?', detail: expect.stringContaining('Did you mean /api/v1/items?') });
    expect((await backend.engine.handle(context('/unknown'))).body).not.toHaveProperty('hint');
    expect((await backend.engine.handle(context('/api/v1/items'))).status).toBe(200);
  } finally { backend.engine.close(); }
});

it('AC-M22: new MCP settings cannot write; saved profiles keep their permissions', () => {
  const home = tempDir();
  expect(allows(permissionsFromSettings(readMcpSettings(home)), { name: 'create_record', scope: 'write' })).toBe(false);
  writeFileSync(join(home, SETTINGS_FILE), JSON.stringify({ profile: 'standard' }));
  expect(allows(permissionsFromSettings(readMcpSettings(home)), { name: 'create_record', scope: 'write' })).toBe(true);
});

it('AC-M22: invalid login retains DummyJSON 400 compatibility', async () => {
  const backend = fixture({ name: 'auth', endpoints: [{ id: 'login', type: 'auth', action: 'login', method: 'POST', path: '/auth/login' }] });
  try {
    const response = await backend.engine.handle(context('/auth/login', 'POST', { username: 'unknown', password: 'wrong' }));
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ message: 'Invalid credentials' });
  } finally { backend.engine.close(); }
});
