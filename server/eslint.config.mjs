import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist',
      '**/coverage',
      '**/prisma/contract.d.ts',
      '**/prisma/migrations',
      // Has packages of its own, and TypeScript checks it when it is built.
      'strapi',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-console': 'error',
      curly: ['error', 'all'],
      eqeqeq: 'error',
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  { files: ['portal/**/*.{ts,tsx}'], extends: [reactHooks.configs.flat.recommended] },
  {
    // The portal's website is built from the contract as well.
    files: ['api/src/contract/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!zod$|\\./|\\.\\./(?!\\.\\./|shared|features))',
              message: 'The contract may import only zod and itself.',
            },
          ],
        },
      ],
    },
  },
  { files: ['**/*.mjs'], extends: [tseslint.configs.disableTypeChecked] },
  // Command line scripts talk to the person who runs them.
  { files: ['**/scripts/**'], rules: { 'no-console': 'off' } },
  prettier,
);
