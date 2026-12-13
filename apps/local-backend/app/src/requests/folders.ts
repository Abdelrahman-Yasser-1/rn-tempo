import type {
  RunnerFolder,
  RunnerRunReport,
  RunnerRunResult,
  RunnerTree,
} from '../api/admin-api.gen';

/** The collection or folder at a path, if the tree has it. */
export function findFolder(tree: RunnerTree | undefined, path: string): RunnerFolder | undefined {
  const walk = (folders: readonly RunnerFolder[]): RunnerFolder | undefined => {
    for (const folder of folders) {
      if (folder.path === path) return folder;
      if (path.startsWith(`${folder.path}/`)) return walk(folder.folders);
    }
    return undefined;
  };
  return walk(tree?.collections ?? []);
}

/** Every folder path of the tree (collections and the folders inside them), in tree order. */
export function folderPaths(tree: RunnerTree | undefined): string[] {
  const out: string[] = [];
  const walk = (folders: readonly RunnerFolder[]) => {
    for (const folder of folders) {
      out.push(folder.path);
      walk(folder.folders);
    }
  };
  walk(tree?.collections ?? []);
  return out;
}

/** Every request in a folder and the folders inside it. */
export function countRequests(folder: RunnerFolder): number {
  return (
    folder.requests.length + folder.folders.reduce((sum, child) => sum + countRequests(child), 0)
  );
}

/** Whether a path is the folder itself or anything inside it. */
export const isUnder = (path: string, folder: string): boolean =>
  path === folder || path.startsWith(`${folder}/`);

/** A path after `from` moved to `to`: the same path when it isn't under `from`. */
export const movedPath = (path: string, from: string, to: string): string =>
  isUnder(path, from) ? `${to}${path.slice(from.length)}` : path;

/** The last name of a path (`Shop/Cart/Add` reads `Add`). */
export const lastName = (path: string): string => path.split('/').at(-1) ?? path;

/** The folder a path is in (`Shop/Cart/Add` reads `Shop/Cart`), or '' for a collection. */
export const parentOf = (path: string): string => path.split('/').slice(0, -1).join('/');

/** The names a file or folder may not have: the engine refuses these characters in a name. */
export const BAD_NAME = /[\\/:*?"<>|]/;

/** What is wrong with a new name for a file or folder, or null when it will do. */
export function nameProblem(name: string, taken: readonly string[]): string | null {
  const trimmed = name.trim();
  if (trimmed === '') return 'Give it a name.';
  if (BAD_NAME.test(trimmed)) return 'A name can’t hold / \\ : * ? " < > or |.';
  if (trimmed === '.' || trimmed === '..') return 'Pick another name.';
  if (taken.some((item) => item.toLowerCase() === trimmed.toLowerCase()))
    return `${trimmed} is already here.`;
  return null;
}

/** The newest result for a request among the runs this session made, newest run first. */
export function lastResult(
  runs: readonly RunnerRunReport[],
  path: string,
): RunnerRunResult | undefined {
  for (const run of runs) {
    const result = run.results.find((item) => item.path === path);
    if (result !== undefined) return result;
  }
  return undefined;
}

/** The newest run of this folder, or of a folder it is in. */
export const lastRunOf = (
  runs: readonly RunnerRunReport[],
  path: string,
): RunnerRunReport | undefined => runs.find((run) => isUnder(path, run.collection));

/** `list` with `name` taken out and put back before (or after) `target`. */
export function reordered(
  list: readonly string[],
  name: string,
  target: string,
  after: boolean,
): string[] {
  const rest = list.filter((item) => item !== name);
  const index = rest.indexOf(target);
  if (index === -1) return [...list];
  const at = after ? index + 1 : index;
  return [...rest.slice(0, at), name, ...rest.slice(at)];
}
