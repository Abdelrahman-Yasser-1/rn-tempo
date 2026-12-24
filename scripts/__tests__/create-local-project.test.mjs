import assert from 'node:assert/strict';
import { test } from 'node:test';

import { useLocalPackages } from '../create-local-project.mjs';

test('reads the shared packages from packed files and leaves the others alone', () => {
  const pkg = {
    name: 'demo',
    dependencies: { zod: '4.0.0' },
    devDependencies: { '@rn-tempo/tsconfig': '0.0.0', jest: '30.0.0' },
    resolutions: { ws: '8.0.0' },
  };

  assert.deepEqual(useLocalPackages(pkg, ['@rn-tempo/tsconfig', '@rn-tempo/contracts']), {
    name: 'demo',
    dependencies: { zod: '4.0.0' },
    devDependencies: { '@rn-tempo/tsconfig': 'file:./.tempo/packages/rn-tempo-tsconfig.tgz', jest: '30.0.0' },
    resolutions: {
      ws: '8.0.0',
      '@rn-tempo/tsconfig': 'file:./.tempo/packages/rn-tempo-tsconfig.tgz',
      // Not a dependency of the project itself, but of the shared packages.
      '@rn-tempo/contracts': 'file:./.tempo/packages/rn-tempo-contracts.tgz',
    },
  });
});
