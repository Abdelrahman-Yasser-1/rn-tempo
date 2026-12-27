// @tempo-feature:storybook:start
const path = require('node:path');
// @tempo-feature:storybook:end

const { getDefaultConfig } = require('@react-native/metro-config');
const { withRozenite } = require('@rozenite/metro');
// @tempo-feature:storybook:start
const { withStorybook } = require('@storybook/react-native/withStorybook');

const STORY_ACTIONS = path.join(__dirname, 'src/features/component-preview/utils/storyActions.ts');
// @tempo-feature:storybook:end

const defaultConfig = getDefaultConfig(__dirname);

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * Rozenite (DevTools plugins for TanStack Query, MMKV and network) is on outside production
 * bundles. Storybook replaces the app entry when STORYBOOK_ENABLED=true.
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
let finalConfig = defaultConfig;

// @tempo-feature:storybook:start
// STORYBOOK_ENABLED=true swaps the entry to .rnstorybook/index.tsx; unset, Storybook code is stubbed.
finalConfig = withStorybook(finalConfig, {
  enabled: process.env.STORYBOOK_ENABLED === 'true',
  configPath: './.rnstorybook',
});

// The component preview of the debug menu reads the same story files inside the app.
if (process.env.STORYBOOK_ENABLED !== 'true') {
  const { resolveRequest } = finalConfig.resolver;
  finalConfig = {
    ...finalConfig,
    transformer: { ...finalConfig.transformer, unstable_allowRequireContext: true },
    resolver: {
      ...finalConfig.resolver,
      resolveRequest(context, moduleName, platform) {
        const resolve = resolveRequest ?? context.resolveRequest;
        return moduleName === 'storybook/actions'
          ? { type: 'sourceFile', filePath: STORY_ACTIONS }
          : resolve(context, moduleName, platform);
      },
    },
  };
}
// @tempo-feature:storybook:end
module.exports = withRozenite(finalConfig, {
  enabled: process.env.NODE_ENV !== 'production',
});
