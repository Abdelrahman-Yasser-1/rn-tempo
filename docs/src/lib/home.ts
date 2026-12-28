import { gitConfig } from './shared';

/** The choices of the phone on the first page. Each combination is one real screenshot of the app. */
export const screens = [
  { id: 'settings', label: 'Settings' },
  { id: 'sign-in', label: 'Sign in' },
  { id: 'help', label: 'Help' },
] as const;

export const phones = [
  { id: 'ios', label: 'iPhone' },
  { id: 'android', label: 'Android' },
] as const;

export const looks = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'arabic', label: 'Arabic' },
] as const;

export type ScreenId = (typeof screens)[number]['id'];
export type PhoneId = (typeof phones)[number]['id'];
export type LookId = (typeof looks)[number]['id'];

export const picture = (screen: ScreenId, phone: PhoneId, look: LookId) =>
  `/images/home/${screen}-${phone}-${look}.webp`;

type Item = Readonly<{ name: string; text: string; href: string }>;

export const whatIsBuilt: readonly Readonly<{ title: string; items: readonly Item[] }>[] = [
  {
    title: 'For the people who use your app',
    items: [
      {
        name: 'Accounts',
        text: 'Sign in, register, reset a password, one-time codes.',
        href: '/docs/features/auth',
      },
      {
        name: 'Settings',
        text: 'Language, theme, text size and support.',
        href: '/docs/features/settings',
      },
      {
        name: 'Notifications',
        text: 'A list of messages from your team, with the unread number.',
        href: '/docs/features/notification-center',
      },
      {
        name: 'Help',
        text: 'Questions and answers, and a form to write to you.',
        href: '/docs/features/help-center',
      },
      {
        name: 'App lock',
        text: 'Face ID, a fingerprint or the code of the phone opens the app.',
        href: '/docs/features/app-lock',
      },
      {
        name: 'Five languages',
        text: 'Arabic reads from right to left on every screen.',
        href: '/docs/features/i18n',
      },
    ],
  },
  {
    title: 'For you, while you build',
    items: [
      {
        name: 'Local backend',
        text: 'Accounts and data on your computer, from the first run.',
        href: '/docs/backend',
      },
      {
        name: 'Three environments',
        text: 'Dev, staging and prod as three apps on one phone.',
        href: '/docs/getting-started/run-envs',
      },
      {
        name: 'Generators',
        text: 'One command writes a new screen, feature or component.',
        href: '/docs/cli/generate',
      },
      {
        name: 'Design system',
        text: 'Colors, sizes and shared components, in light and dark.',
        href: '/docs/architecture/design-system',
      },
      {
        name: 'Debug menu',
        text: 'Tools for developers inside dev and staging builds.',
        href: '/docs/architecture/debug-menu',
      },
      {
        name: 'Storybook',
        text: 'Every shared component on its own screen.',
        href: '/docs/features/storybook',
      },
    ],
  },
  {
    title: 'For your team',
    items: [
      {
        name: 'Checked rules',
        text: 'Tools check types, imports, names and translations.',
        href: '/docs/standards',
      },
      {
        name: 'Tests',
        text: 'Jest with a real local API, and flows that tap through the app.',
        href: '/docs/walkthrough/tests',
      },
      {
        name: 'CI',
        text: 'Checks on pull requests, cloud builds and releases.',
        href: '/docs/features/ci-github',
      },
      {
        name: 'Feature flags',
        text: 'Turn a feature off, ask for an update, or show maintenance.',
        href: '/docs/features/feature-flags',
      },
      {
        name: 'Crash reporting',
        text: 'One interface for the service that you choose.',
        href: '/docs/features/crash-reporting',
      },
      {
        name: 'AI tools',
        text: 'The same rules for Claude Code, Cursor, Copilot and Codex.',
        href: '/docs/ai',
      },
    ],
  },
];

/** Until the first release on npm, a project is made from a clone. See the page "Create a project". */
export const startSteps: readonly Readonly<{ title: string; command: string }>[] = [
  {
    title: 'Get the template.',
    command: `git clone https://github.com/${gitConfig.user}/${gitConfig.repo}.git\ncd ${gitConfig.repo}\nyarn install`,
  },
  {
    title: 'Make your project. It lands next to the template.',
    command: 'yarn create:local Demo --bundle-id com.example.demo',
  },
  { title: 'Start its backend, and leave it running.', command: 'cd ../Demo\nyarn backend' },
  { title: 'In a second terminal, in the folder Demo, open the app.', command: 'yarn ios:dev' },
];
