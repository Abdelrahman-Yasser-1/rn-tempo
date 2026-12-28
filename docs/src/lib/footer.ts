import { gitConfig } from './shared';

const repo = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;

type Group = Readonly<{
  title: string;
  items: readonly Readonly<{ text: string; href: string }>[];
}>;

/** The links at the end of the first page. */
export const footer: readonly Group[] = [
  {
    title: 'Start',
    items: [
      {
        text: 'Create a project',
        href: '/docs/getting-started/create-project',
      },
      { text: 'What to install', href: '/docs/getting-started/prerequisites' },
      { text: 'Walkthrough', href: '/docs/walkthrough' },
    ],
  },
  {
    title: 'Docs',
    items: [
      { text: 'Features', href: '/docs/features' },
      { text: 'Recipes', href: '/docs/recipes' },
      { text: 'Commands', href: '/docs/cli' },
      { text: 'Server', href: '/docs/server' },
    ],
  },
  {
    title: 'Project',
    items: [
      { text: 'Source code', href: repo },
      { text: 'Report a problem', href: `${repo}/issues` },
      { text: 'MIT licence', href: `${repo}/blob/${gitConfig.branch}/LICENSE` },
    ],
  },
];
