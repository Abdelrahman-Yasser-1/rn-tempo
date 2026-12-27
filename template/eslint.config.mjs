import { createConfig } from '@rn-tempo/eslint-config';

/**
 * Dependency ownership of this project, merged over the template's DEPENDENCY_POLICY. Every runtime
 * dependency in package.json needs an entry (`yarn lint:deps` fails otherwise):
 *   'some-sdk': { kind: 'owned', owners: ['src/services/some/**'], message: 'Use @services/some.' }
 *   'some-lib': { kind: 'free', reason: 'Used across the app.' }
 *   'some-native': { kind: 'native', reason: 'Linked natively; no JS import.' }
 */
export const dependencies = {};

export default [
  {
    ignores: [
      '**/node_modules',
      'android',
      'ios',
      'vendor',
      'coverage',
      '.rnstorybook/storybook.requires.ts',
      'e2e',
      // The Mockrain folder: backend.json and handlers are written by the engine and its app.
      'backend',
      'scripts/ai-log',
      // svgr output: default exports and JSX attribute strings, which our rules forbid.
      'src/assets/generated',
      'storybook-static', // @tempo-feature:storybook
    ],
  },
  ...createConfig({
    root: import.meta.dirname,
    structure: true,
    stories: true, // @tempo-feature:storybook
    dependencies,
  }),
  // @tempo-feature:storybook:start
  {
    // Storybook loads these files through their default export.
    files: ['.storybook/*.{ts,tsx}'],
    rules: { 'import-x/no-default-export': 'off' },
  },
  {
    // Each file takes the place of a package in the browser, so its exports, names and imports are those of the package.
    files: ['.storybook/stand-ins/**'],
    rules: {
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/no-empty-function': 'off',
      'import-x/no-default-export': 'off',
      'react-native/no-color-literals': 'off',
      'rn-tempo/restricted-syntax': 'off',
      'sonarjs/no-internal-api-use': 'off',
    },
  },
  // @tempo-feature:storybook:end
];
