import path from 'node:path';

import type { StorybookConfig } from '@storybook/react-native-web-vite';
import type { Alias, Plugin } from 'vite';

import { babelAliases } from '../babel/aliases.js';

const standIn = (file: string) => path.join(import.meta.dirname, 'stand-ins', file);

/** Packages that only a phone has, and what a browser gets for them. */
const STAND_INS = [
  {
    find: '@react-native/assets-registry/registry',
    replacement: 'react-native-web/dist/modules/AssetRegistry',
  },
  { find: /^@callstack\/liquid-glass$/, replacement: standIn('liquidGlass.ts') },
  { find: /^@d11\/react-native-fast-image$/, replacement: standIn('fastImage.tsx') },
  { find: /^@react-native-community\/datetimepicker$/, replacement: standIn('dateTimePicker.tsx') },
  { find: /^@react-native-documents\/picker$/, replacement: standIn('pickers.ts') },
  { find: /^@react-native-firebase\/.*$/, replacement: standIn('firebase.ts') },
  { find: /^lottie-react-native$/, replacement: standIn('lottie.tsx') },
  { find: /^react-native-config$/, replacement: standIn('config.ts') },
  { find: /^react-native-image-picker$/, replacement: standIn('pickers.ts') },
  { find: /^react-native-keyboard-controller$/, replacement: standIn('keyboard.tsx') },
  { find: /^react-native-keychain$/, replacement: standIn('keychain.ts') },
  { find: /^react-native-localize$/, replacement: standIn('localize.ts') },
  { find: /^react-native-maps$/, replacement: standIn('maps.tsx') },
  { find: /^react-native-mmkv$/, replacement: standIn('mmkv.ts') },
  { find: /^react-native-restart$/, replacement: standIn('restart.ts') },
  { find: /^react-native-safe-area-context$/, replacement: standIn('safeArea.ts') },
  { find: /^react-native-webview$/, replacement: standIn('webView.tsx') },
];

/**
 * `react-native` itself. The framework puts its own alias for it before all others, so this looks at
 * what comes out of that one.
 */
const reactNative: Plugin = {
  name: 'stand-in-react-native',
  enforce: 'pre',
  resolveId: (source) =>
    /^react-native(?:-web(?:\/dist\/index)?)?$/.test(source) ? standIn('reactNative.ts') : null,
};

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.tsx'],
  core: { disableTelemetry: true },
  framework: {
    name: '@storybook/react-native-web-vite',
    options: {
      pluginReactOptions: {
        babel: {
          // The plugins of babel.config.js. Its presets are for Metro.
          plugins: [
            './babel/inline-app-version',
            ['react-native-unistyles/plugin', { root: 'src' }],
            [
              'module-resolver',
              { root: ['./'], extensions: ['.ts', '.tsx', '.js', '.json'], alias: babelAliases() },
            ],
            'react-native-worklets/plugin',
          ],
        },
      },
    },
  },
  viteFinal: (vite) => {
    const alias = vite.resolve?.alias ?? [];
    const own: readonly Alias[] = Array.isArray(alias)
      ? (alias as readonly Alias[])
      : Object.entries(alias).map(([find, replacement]) => ({
          find,
          replacement: String(replacement),
        }));
    return {
      ...vite,
      plugins: [reactNative, ...(vite.plugins ?? [])],
      resolve: { ...vite.resolve, alias: [...STAND_INS, ...own] },
    };
  },
};

export default config;
