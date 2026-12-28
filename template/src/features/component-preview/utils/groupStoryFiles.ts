import { describeStoryFile, type StoryFileInfo } from './storyReader';

export type StoryGroup = Readonly<{ group: string; files: readonly StoryFileInfo[] }>;

const SHARED = 'shared';
/** One sorter for every name: on Android, `localeCompare` makes a new one for every two names. */
const { compare } = new Intl.Collator('en');

/** The story files whose name or group has the query in it: the shared ones first, then by feature. */
export function groupStoryFiles(paths: readonly string[], query: string): readonly StoryGroup[] {
  const wanted = query.trim().toLowerCase();
  const groups = new Map<string, StoryFileInfo[]>();
  for (const file of paths.map((path) => describeStoryFile(path))) {
    if ([file.name, file.group].some((text) => text.toLowerCase().includes(wanted))) {
      groups.set(file.group, [...(groups.get(file.group) ?? []), file]);
    }
  }
  return [...groups]
    .map(([group, files]) => ({
      group,
      files: [...files].sort((a, b) => compare(a.name, b.name)),
    }))
    .sort((a, b) => {
      if (a.group === SHARED || b.group === SHARED) {
        return a.group === SHARED ? -1 : 1;
      }
      return compare(a.group, b.group);
    });
}
