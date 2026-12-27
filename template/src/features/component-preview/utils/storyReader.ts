import type { ComponentType, ReactNode } from 'react';

type Values = Readonly<Record<string, unknown>>;

/** The parts of a story that the examples of this app use. */
type StoryPart = Readonly<{
  args?: Values;
  render?: (args: never) => ReactNode;
  parameters?: Values;
}>;

/** A `*.stories.tsx` file: its default export describes the component, the others are examples. */
export type StoryFile = Readonly<
  { default: StoryPart & Readonly<{ title?: string; component?: unknown }> } & Record<
    string,
    unknown
  >
>;

export type StoryFileInfo = Readonly<{
  /** The key of the file in the registry. */
  path: string;
  name: string;
  /** `shared`, or the folder name of the feature. */
  group: string;
}>;

export type Example = Readonly<{
  id: string;
  title: string;
  Component: ComponentType<Values>;
  args: Values;
  /** It fills the screen, so it needs a height. Storybook's own `layout: 'fullscreen'` says so. */
  isPage: boolean;
}>;

/** What the list needs to know about a file, without loading it. */
export function describeStoryFile(path: string): StoryFileInfo {
  const parts = path.split('/');
  const feature = parts.indexOf('features');
  return {
    path,
    name: (parts.at(-1) ?? path).replace('.stories.tsx', ''),
    group: feature === -1 ? 'shared' : (parts[feature + 1] ?? 'shared'),
  };
}

/** `WithCloseButton` becomes `With close button`. */
function titleOf(id: string): string {
  const words = id.replaceAll(/(?<=[a-z\d])(?=[A-Z])/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Reads the examples of a file as Storybook does: the values of the example lie over the ones of the file.
 * Metro hands them over by alphabet, so the main example is put first here.
 */
export function readExamples(file: StoryFile): readonly Example[] {
  const { default: meta, ...stories } = file;
  const entries = Object.entries(stories);
  const isMain = ([id]: (typeof entries)[number]) => id === 'Playground';
  const ordered = [...entries.filter(isMain), ...entries.filter((entry) => !isMain(entry))];
  return ordered.map(([id, story]) => {
    const { args, render, parameters } = story as StoryPart;
    // A render is drawn as a component of its own, so it may use hooks.
    const Component = (render ?? meta.render ?? meta.component) as ComponentType<Values>;
    const { layout } = { ...meta.parameters, ...parameters };
    return {
      id,
      title: titleOf(id),
      Component,
      args: { ...meta.args, ...args },
      isPage: layout === 'fullscreen',
    };
  });
}
