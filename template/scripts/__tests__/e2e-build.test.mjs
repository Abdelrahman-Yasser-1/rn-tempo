import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { gradleArgs, withApiUrl } from '../e2e-build.mjs';

test('points the app at the local backend and keeps every other key', () => {
  const env = '# API_BASE_URL=commented\nAPI_BASE_URL=https://a.test\nLOG_LEVEL=debug\n';
  assert.equal(
    withApiUrl(env, 'http://localhost:8555'),
    '# API_BASE_URL=commented\nAPI_BASE_URL=http://localhost:8555\nLOG_LEVEL=debug\n',
  );
});

test('works on the real .env.dev', () => {
  const env = readFileSync(new URL('../../.env.dev', import.meta.url), 'utf8');
  assert.match(withApiUrl(env, 'http://localhost:1'), /^API_BASE_URL=http:\/\/localhost:1$/m);
});

test('fails when there is no address to replace', () => {
  assert.throws(() => withApiUrl('LOG_LEVEL=debug\n', 'http://localhost:1'), /no API_BASE_URL/);
});

test('builds only the ABI of the emulator', () => {
  assert.ok(gradleArgs('arm64').includes('-PreactNativeArchitectures=arm64-v8a'));
  assert.ok(gradleArgs('x64').includes('-PreactNativeArchitectures=x86_64'));
});
