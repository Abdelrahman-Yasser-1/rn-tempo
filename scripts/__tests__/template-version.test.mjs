import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { syncTemplate, tagTemplate } from '../template-version.mjs';

function repoWith({ cli, template }) {
  const root = mkdtempSync(path.join(tmpdir(), 'template-version-'));
  const write = (file, value) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), JSON.stringify(value));
  };
  write('packages/cli/package.json', { version: cli });
  write('template/.tempo.json', { templateVersion: template, createdWith: `@rn-tempo/create-app@${template}`, features: [] });
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  git('config', 'tag.gpgSign', 'false');
  git('config', 'core.hooksPath', '/dev/null');
  git('commit', '-q', '--allow-empty', '--no-gpg-sign', '-m', 'start');
  return { root, git };
}

test('gives the template the version of the CLI and keeps the rest', () => {
  const { root } = repoWith({ cli: '1.2.0', template: '1.1.0' });
  assert.equal(syncTemplate(root), '1.2.0');
  assert.deepEqual(JSON.parse(readFileSync(path.join(root, 'template/.tempo.json'), 'utf8')), {
    templateVersion: '1.2.0',
    createdWith: '@rn-tempo/create-app@1.2.0',
    features: [],
  });
});

test('creates the tag that the CLI downloads', () => {
  const { root, git } = repoWith({ cli: '1.2.0', template: '1.2.0' });
  assert.equal(tagTemplate(root), 'v1.2.0');
  assert.equal(git('tag', '--points-at', 'HEAD'), 'v1.2.0');
});

test('does not tag a template with another version', () => {
  const { root, git } = repoWith({ cli: '1.2.0', template: '1.1.0' });
  assert.throws(() => tagTemplate(root), /Run yarn version:packages first/);
  assert.equal(git('tag'), '');
});
