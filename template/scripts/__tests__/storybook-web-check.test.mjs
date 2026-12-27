import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';

import { fileFor, findChrome, storiesOf } from '../storybook-web-check.mjs';

describe('findChrome', () => {
  it('takes CHROME_PATH before the usual places', () => {
    assert.equal(
      findChrome({ CHROME_PATH: '/my/chrome' }, () => true),
      '/my/chrome',
    );
  });

  it('looks in the usual places', () => {
    const only = '/usr/bin/google-chrome';
    assert.equal(
      findChrome({}, (file) => file === only),
      only,
    );
  });

  it('says what to do when there is none', () => {
    assert.throws(() => findChrome({}, () => false), /CHROME_PATH/);
  });
});

describe('storiesOf', () => {
  it('leaves out what is not a story, and knows which one throws', () => {
    const entries = {
      a: { id: 'a--one', type: 'story' },
      b: { id: 'b--docs', type: 'docs' },
      c: { id: 'c--broken', type: 'story', tags: ['dev', 'throws'] },
    };
    assert.deepEqual(storiesOf({ entries }), [
      { id: 'a--one', throws: false },
      { id: 'c--broken', throws: true },
    ]);
  });
});

describe('fileFor', () => {
  const folder = path.resolve('/site');

  it('finds the file of an address', () => {
    assert.equal(fileFor(folder, '/'), path.join(folder, 'index.html'));
    assert.equal(fileFor(folder, '/iframe.html?id=a'), path.join(folder, 'iframe.html'));
  });

  it('AC-9: serves nothing outside the folder', () => {
    assert.equal(fileFor(folder, '/..%2f.env.dev'), undefined);
    assert.equal(fileFor(folder, '/..%2fsite-2/a'), undefined);
  });
});
