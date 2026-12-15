import { join } from 'node:path';
import { Engine } from '../src/engine.ts';
import { RunnerFiles } from '../src/runner/files.ts';
import { runCollection } from '../src/runner/collection.ts';
import { sendInProcess } from '../src/runner/send.ts';
import { tempDir } from './helpers.ts';
import { expect, it } from 'vitest';
import { PRESETS, presetDefinition, createBackend, openBackend } from '../src/folder.ts';
import { parseBackend } from '../src/schema.ts';
import { fixture, publicRequest, context } from './wp1-helpers.ts';

it('AC-M2: presets select network only for mobile and shop', () => {
  for (const preset of PRESETS) expect(presetDefinition('test', preset).listenOnNetwork).toBe(preset === 'tempo-template' || preset === 'shop-demo');
});

it('AC-M11: non-Tempo presets require bearer for CRUD writes and restrict CORS', () => {
  for (const preset of PRESETS) {
    const definition = parseBackend(presetDefinition('test', preset));
    if (preset === 'tempo-template') {
      expect(definition.cors).toBeUndefined();
      expect(definition.endpoints.find((e) => e.type === 'crud' && e.method === 'POST')?.auth).toBe('none');
      continue;
    }
    expect(definition.cors?.origins).toEqual(['http://localhost:*', 'http://127.0.0.1:*']);
    for (const endpoint of definition.endpoints.filter((e) => e.type === 'crud' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(e.method))) expect(endpoint.auth).toBe('bearer');
  }
});

it('AC-M11: blocked preflights name CORS, and localhost wildcard ports match safely', async () => {
  for (const cors of [undefined, { origins: ['http://localhost:*', 'http://127.0.0.1:*'] }]) {
    const backend = fixture({ name: 'cors', ...(cors === undefined ? {} : { cors }) });
    try {
      for (const origin of ['https://evil.test', 'http://localhost.evil:3000', 'https://localhost:3000']) {
        const reply = await publicRequest(backend.engine, '/hello', { origin, 'access-control-request-method': 'POST' }, 'OPTIONS');
        expect(reply.status).toBe(403);
        expect(reply.wire).toContain('CORS blocked');
        expect(reply.wire).toContain('cors');
      }
      for (const origin of ['http://localhost:3000', 'http://127.0.0.1:5173', 'http://localhost']) {
        const reply = await publicRequest(backend.engine, '/hello', { origin, 'access-control-request-method': 'POST' }, 'OPTIONS');
        expect(reply.status).toBe(cors === undefined ? 403 : 204);
        if (cors !== undefined) expect(reply.headers['access-control-allow-origin']).toBe(origin);
      }
    } finally { backend.engine.close(); }
  }
});

it('AC-M11: a preset refuses anonymous writes and the Shop saved collection still passes', async () => {
  const dir = join(tempDir(), 'shop');
  createBackend(dir, { name: 'Shop', preset: 'shop-demo' });
  const engine = Engine.start(openBackend(dir), { testMode: true });
  try {
    const response = await engine.handle(context('/api/v1/products', 'POST', { title: 'Blocked', price: 1 }));
    expect(response.status).toBe(401);
    const report = await runCollection(new RunnerFiles({ dir, dataDir: engine.folder.dataDir, secrets: engine.secrets, baseUrl: () => 'http://localhost' }), { collection: 'Shop API', variables: { baseUrl: 'http://localhost' } }, (request) => sendInProcess(engine, request));
    expect(report.failed).toBe(0);
    expect(report.passed).toBe(5);
  } finally { engine.close(); }
});
