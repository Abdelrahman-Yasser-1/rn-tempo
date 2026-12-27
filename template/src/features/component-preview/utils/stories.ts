import { isProd } from '@config/env';

import type { StoryFile } from './storyReader';

export type Stories = Readonly<{
  paths: readonly string[];
  load: (path: string) => StoryFile;
}>;

/**
 * The story files of the app, or nothing in a release build. The `require` sits directly inside this exact `if`, which Metro folds
 * away in release bundles, so no story ever ships.
 */
export function openStories(): Stories | null {
  if (__DEV__ && !isProd) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- guarded require keeps the stories out of release bundles
    const { STORY_PATHS, loadStoryFile } = require('./storyFiles') as {
      STORY_PATHS: readonly string[];
      loadStoryFile: (path: string) => StoryFile;
    };
    return { paths: STORY_PATHS, load: loadStoryFile };
  }
  return null;
}
