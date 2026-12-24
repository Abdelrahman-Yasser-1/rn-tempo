import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const inThisRepository = fileURLToPath(new URL('../../template/src', import.meta.url));
const inProject = fileURLToPath(new URL('../../src', import.meta.url));
/** The app whose schemas the contract test uses. */
const appSource = existsSync(inThisRepository) ? inThisRepository : inProject;

export default defineConfig({
  resolve: {
    alias: [
      {
        find: '@services/logger/logger',
        replacement: fileURLToPath(new URL('test/app-logger.ts', import.meta.url)),
      },
      // The path aliases of the app.
      { find: /^@(features|services|shared|config)\//, replacement: `${appSource}/$1/` },
    ],
  },
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts', 'scripts/**/*.test.ts'],
    globalSetup: './test/global-setup.ts',
    provide: { appSource },
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});
