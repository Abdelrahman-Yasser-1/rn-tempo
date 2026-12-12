import { useState } from 'react';

import type { RunnerTree } from '../api/admin-api.gen';
import { Modal } from '../ui/Modal';

export type SaveDialogProps = Readonly<{
  tree: RunnerTree | undefined;
  suggested: string;
  busy: boolean;
  error: string | null;
  onSave: (path: string) => void;
  onClose: () => void;
}>;

/** Every folder path of the tree (collections and the folders inside them), for the folder picker. */
function folderPaths(tree: RunnerTree | undefined): string[] {
  const out: string[] = [];
  const walk = (folders: RunnerTree['collections']) => {
    for (const folder of folders) {
      out.push(folder.path);
      walk(folder.folders);
    }
  };
  walk(tree?.collections ?? []);
  return out;
}

/** Every saved request's path, to refuse saving over one. */
function requestPaths(tree: RunnerTree | undefined): Set<string> {
  const out = new Set<string>();
  const walk = (folders: RunnerTree['collections']) => {
    for (const folder of folders) {
      for (const request of folder.requests) out.add(request.path.toLowerCase());
      walk(folder.folders);
    }
  };
  walk(tree?.collections ?? []);
  return out;
}

/** The names a saved file may not have: the engine refuses these characters in a name. */
const BAD_NAME = /[\\/:*?"<>|]/;

/**
 * Save a new request as a file: pick a collection or folder (or name a new collection) and a name. The file is
 * `requests/<folder>/<name>.json` in the backend's folder, so it shows up in git.
 */
export function SaveDialog({ tree, suggested, busy, error, onSave, onClose }: SaveDialogProps) {
  const folders = folderPaths(tree);
  const [folder, setFolder] = useState(folders[0] ?? '');
  const [collection, setCollection] = useState(folders.length === 0 ? 'Requests' : '');
  const [name, setName] = useState(suggested);
  const target = (folder === '' ? collection.trim() : folder) + '/' + name.trim();
  const problem =
    name.trim() === ''
      ? 'Give the request a name.'
      : BAD_NAME.test(name)
        ? 'A name can’t hold / \\ : * ? " < > or |.'
        : folder === '' && collection.trim() === ''
          ? 'Name the new collection.'
          : folder === '' && BAD_NAME.test(collection)
            ? 'A collection name can’t hold / \\ : * ? " < > or |.'
            : requestPaths(tree).has(target.toLowerCase())
              ? `${target} is already saved. Pick another name, or open that request and save it there.`
              : null;
  return (
    <Modal title="Save request" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (problem === null) onSave(target);
        }}
      >
        <label>
          Folder
          <select
            value={folder}
            onChange={(event) => {
              setFolder(event.target.value);
            }}
          >
            {folders.map((path) => (
              <option key={path} value={path}>
                {path}
              </option>
            ))}
            <option value="">New collection…</option>
          </select>
        </label>
        {folder === '' && (
          <label>
            Collection name
            <input
              value={collection}
              onChange={(event) => {
                setCollection(event.target.value);
              }}
            />
          </label>
        )}
        <label>
          Name
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </label>
        <p className="runner-muted">Saved as requests/{target}.json in this backend’s folder.</p>
        {problem !== null && name !== '' && (
          <p className="runner-muted" role="status">
            {problem}
          </p>
        )}
        {error !== null && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={problem !== null || busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
