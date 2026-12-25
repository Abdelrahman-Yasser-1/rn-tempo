import { projectStructureParser, projectStructurePlugin } from 'eslint-plugin-project-structure';

const KEBAB = '{kebab-case}';
const NON_CODE = ['**/*.{ts,tsx,js,jsx,mjs,cjs}'];

const file = (name, enforceExistence) => ({
  name,
  ...(enforceExistence ? { enforceExistence } : {}),
});
const folder = (name, children) => ({
  name,
  children: [file('.gitkeep'), ...children],
});

const camelFiles = [file('{camelCase}.ts'), file('{camelCase}.test.ts'), file('{camelCase}.d.ts')];

/** `<X>Screen/` folders: screen, its test and a barrel are mandatory (contract C5); the logic hook is optional. */
const screenFolders = folder('{PascalCase}Screen', [
  file('{FolderName}.tsx', ['{NodeName}.test.tsx', 'index.ts']),
  file('{FolderName}.test.tsx'),
  file('use{FolderName}.ts'),
  file('use{FolderName}.test.ts'),
  file('styles.ts'),
  file('index.ts'),
]);

const serviceFiles = [file('{PascalCase}.tsx'), file('{PascalCase}.test.tsx'), ...camelFiles];

const featureChildren = [
  folder('api', [file('{camelCase}(.api)?.ts'), file('{camelCase}(.api)?.test.ts')]),
  folder('components', [
    folder('{PascalCase}', [
      file('{FolderName}.tsx', ['index.ts']),
      file('{FolderName}.test.tsx'),
      file('{FolderName}.stories.tsx'),
      file('use{FolderName}.ts'),
      file('use{FolderName}.test.ts'),
      file('index.ts'),
      file('styles.ts'),
      file('types.ts'),
    ]),
  ]),
  folder('hooks', [file('use{PascalCase}.ts'), file('use{PascalCase}.test.ts')]),
  folder('screens', [screenFolders]),
  folder('store', [file('{camelCase}.store.ts'), file('{camelCase}.store.test.ts')]),
  folder('types', [file('index.ts')]),
  folder('utils', [file('{camelCase}.ts'), file('{camelCase}.test.ts')]),
  file('constants.ts'),
  file('index.ts'),
];

/**
 * The files of one component folder (also used by the components of a component module). A project
 * without Storybook has no stories, so they are mandatory only when `stories` is set.
 */
const componentFiles = (stories) => [
  file('{FolderName}.tsx', [
    '{NodeName}.test.tsx',
    ...(stories ? ['{NodeName}.stories.tsx'] : []),
    'index.ts',
  ]),
  file('{FolderName}.test.tsx'),
  file('{FolderName}.stories.tsx'),
  // Extra stories for one component, e.g. IconGallery.stories.tsx (title `Icon/Gallery`).
  file('{FolderName}{PascalCase}.stories.tsx'),
  file('use{FolderName}.ts'),
  file('use{FolderName}.test.ts'),
  file('styles.ts'),
  file('types.ts'),
  file('index.ts'),
];

/** A service-like folder inside a component module: flat camelCase or kebab-case files and tests. */
const moduleServiceFolder = folder('{camelCase}', [
  file('{camelCase}.ts'),
  file('{camelCase}.test.ts'),
  file(`${KEBAB}.ts`),
  file(`${KEBAB}.test.ts`),
]);

/**
 * A component module: a shared component folder that groups one capability (components, hooks,
 * utils and service-like folders) behind its `index.ts`. Screens belong to a feature, never here.
 * Every inner folder keeps its naming rules, and a hook or a component still needs its test (and story).
 */
const moduleFolders = (stories) => [
  folder('components', [folder('{PascalCase}', componentFiles(stories))]),
  folder('hooks', [
    file('use{PascalCase}.ts', ['{nodeName}.test.ts']),
    file('use{PascalCase}.test.ts'),
  ]),
  folder('utils', camelFiles),
  moduleServiceFolder,
  file('types.ts'),
  file('constants.ts'),
  file('README.md'),
];

const sharedComponent = (stories) =>
  folder('{PascalCase}', [...componentFiles(stories), ...moduleFolders(stories)]);

/** Free-form tree for generated or asset content: any file, any nested folder. */
const FREE_TREE = { children: [{ name: '*' }, { name: '*', ruleId: 'free_tree' }] };

/** The folder skeleton of contract C5, rooted at `src/`. */
const folderStructure = (stories) => ({
  structureRoot: 'src',
  structure: [
    file('{camelCase}.d.ts'),
    folder('app', [
      file('{PascalCase}.tsx'),
      file('{PascalCase}.test.tsx'),
      folder('providers', [file('{PascalCase}.tsx'), file('{PascalCase}.test.tsx'), ...camelFiles]),
      folder('bootstrap', camelFiles),
      folder('screens', [screenFolders]),
    ]),
    folder('navigation', [
      file('{PascalCase}.tsx'),
      file('{PascalCase}.ios.tsx'),
      file('{PascalCase}.test.tsx'),
      ...camelFiles,
    ]),
    folder('features', [folder(KEBAB, featureChildren)]),
    folder('shared', [
      folder('components', [file('index.ts'), sharedComponent(stories)]),
      folder('hooks', [
        file('index.ts'),
        file('use{PascalCase}.ts'),
        file('use{PascalCase}.test.ts'),
      ]),
      folder('utils', [file('index.ts'), ...camelFiles]),
      folder('constants', camelFiles),
      folder('types', camelFiles),
    ]),
    // One nested level is allowed (e.g. services/security/pinning); two levels deep is an error.
    folder('services', [folder(KEBAB, [...serviceFiles, folder(KEBAB, serviceFiles)])]),
    folder('theme', camelFiles),
    folder('assets', [
      // Icons that `yarn icons:prune` keeps although no string literal names them.
      file('icons.keep.ts'),
      folder('(fonts|images|icons|animations|generated)', [file('*'), { name: '*', ruleId: 'free_tree' }]),
    ]),
    folder('locales', [folder('[a-z][a-z](-[A-Z][A-Z])?', [file(`${KEBAB}.json`)])]),
    folder('config', camelFiles),
    folder('test-utils', [
      file('{camelCase}.ts'),
      file('{camelCase}.tsx'),
      file('{PascalCase}.tsx'),
      file('{camelCase}.test.ts'),
      { name: '{camelCase}', ruleId: 'test_utils_folder' },
    ]),
  ],
  rules: {
    free_tree: FREE_TREE,
    test_utils_folder: {
      children: [
        file('.gitkeep'),
        file('{camelCase}.ts'),
        file('{camelCase}.test.ts'),
        // Integration smoke tests that render (src/test-utils/integration).
        file('{camelCase}.test.tsx'),
        { name: '{camelCase}', ruleId: 'test_utils_folder' },
      ],
    },
  },
});

/**
 * Folder structure rules (contract C5): unknown folders or files under `src/` are errors, and
 * components and screens must ship their tests and barrel (and stories, when asked).
 * @param {string} root Absolute path of the project (the folder holding tsconfig.json).
 * @param {{ stories?: boolean }} options `stories`: every shared component must ship a story.
 */
export function structureConfig(root, { stories = false } = {}) {
  return [
    {
      name: 'rn-tempo/structure',
      files: ['src/**'],
      plugins: { 'project-structure': projectStructurePlugin },
      rules: {
        'project-structure/folder-structure': ['error', { ...folderStructure(stories), projectRoot: root }],
      },
    },
    {
      // Lets the rule see files ESLint cannot parse (json, images, fonts).
      name: 'rn-tempo/structure/parser',
      files: ['src/**'],
      ignores: NON_CODE,
      languageOptions: { parser: projectStructureParser },
    },
  ];
}
