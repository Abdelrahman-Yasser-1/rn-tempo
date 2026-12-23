import assert from 'node:assert/strict';
import { test } from 'node:test';

import { skipReason } from '../install-hooks.mjs';

const project = '/work/app';

test('installs the hooks at the root of a git repository', () => {
  assert.equal(skipReason({ env: {}, projectDir: project, gitRoot: project }), null);
});

test('skips CI, where nobody commits', () => {
  assert.match(skipReason({ env: { CI: 'true' }, projectDir: project, gitRoot: project }), /CI/);
});

test('skips a folder that is not a git repository yet', () => {
  assert.match(skipReason({ env: {}, projectDir: project, gitRoot: null }), /not a git repository/);
});

test('skips a project nested in another repository, whose hooks it must not replace', () => {
  assert.match(skipReason({ env: {}, projectDir: project, gitRoot: '/work' }), /\/work/);
});
