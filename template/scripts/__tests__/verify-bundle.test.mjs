import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  buildArgs,
  DEV_ONLY_SOURCES,
  findDevOnlySources,
  formatSize,
  parseArgs,
} from '../verify-bundle.mjs';

describe('parseArgs', () => {
  it('bundles both platforms by default', () => {
    assert.deepEqual(parseArgs([]), { platforms: ['ios', 'android'], resetCache: false });
  });

  it('limits to one platform and passes --reset-cache', () => {
    assert.deepEqual(parseArgs(['--platform', 'android', '--reset-cache']), {
      platforms: ['android'],
      resetCache: true,
    });
  });

  it('rejects unknown platforms and arguments', () => {
    assert.throws(() => parseArgs(['--platform', 'web']), /--platform/);
    assert.throws(() => parseArgs(['--platform']), /--platform/);
    assert.throws(() => parseArgs(['--nope']), /Unknown argument/);
  });
});

describe('buildArgs', () => {
  it('builds a production bundle command with source maps', () => {
    assert.deepEqual(buildArgs('ios', 'out', false), [
      'react-native',
      'bundle',
      '--platform',
      'ios',
      '--dev',
      'false',
      '--entry-file',
      'index.js',
      '--bundle-output',
      'out/ios.bundle',
      '--sourcemap-output',
      'out/ios.map',
    ]);
  });

  it('appends --reset-cache when asked', () => {
    assert.equal(buildArgs('android', 'out', true).at(-1), '--reset-cache');
  });
});

describe('findDevOnlySources', () => {
  it('lists the dev-only files of a source map', () => {
    const leaked = '/app/src/features/debug/components/ApiSourceControls/index.ts';
    const sources = ['/app/src/app/App.tsx', leaked];
    assert.deepEqual(findDevOnlySources({ sources }), [leaked]);
    assert.deepEqual(findDevOnlySources({ sources: ['/app/src/app/App.tsx'] }), []);
  });

  it('reads a source map that is split into sections', () => {
    const leaked = '/app/src/features/debug/components/ApiSourceControls/index.ts';
    const sections = [
      { map: { sources: ['__prelude__', null] } },
      { map: { sources: ['/app/src/app/App.tsx', leaked] } },
    ];
    assert.deepEqual(findDevOnlySources({ sections }), [leaked]);
  });

  it('AC-6: finds the examples of components in any folder', () => {
    const story = '/app/src/shared/components/Button/Button.stories.tsx';
    assert.deepEqual(findDevOnlySources({ sources: ['/app/src/app/App.tsx', story] }), [story]);
  });

  it('refuses a source map without the app in it', () => {
    assert.throws(() => findDevOnlySources({ sources: [] }), /App\.tsx is not in the source map/);
  });

  it('watches folders that exist, so a move cannot switch the check off', () => {
    for (const path of DEV_ONLY_SOURCES) {
      assert.ok(existsSync(new URL(`../../${path}`, import.meta.url)), path);
    }
  });
});

describe('formatSize', () => {
  it('uses KB below one megabyte and MB above', () => {
    assert.equal(formatSize(2048), '2.0 KB');
    assert.equal(formatSize(3 * 1024 * 1024), '3.00 MB');
  });
});
