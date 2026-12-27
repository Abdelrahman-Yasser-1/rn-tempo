/// <reference types="@storybook/react-native/metro-env" />
import type { StoryFile } from './storyReader';

// Metro finds the files by itself, so a new story needs no list. A file loads only when it is asked for.
const files = require.context('../../..', true, /\.stories\.tsx$/);

export const STORY_PATHS: readonly string[] = files.keys();

/** Loads one story file. */
export function loadStoryFile(path: string): StoryFile {
  return files<StoryFile>(path);
}
