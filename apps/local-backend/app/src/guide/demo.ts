import { adminGet, adminSend, type Api } from '../api/client';
import type { SnapshotInfo } from '../api/admin-api.gen';
import type { BackendStatus } from '../api/types';
import type { Place } from '../yard/signalStore';

/** The sample project (T17.J3): the engine preset, its name and the snapshot that Reset demo restores. */
export const DEMO_PRESET = 'shop-demo';
export const DEMO_NAME = 'Shop API demo';
export const DEMO_SNAPSHOT = 'Fresh demo';
/** The web folder of a demo made from Home. */
export const DEMO_WEB_FOLDER = 'shop-api-demo';

const KEY = 'mockyard.demo.paths';

/** Backends this app created from the demo preset, kept on this computer. */
export function demoPaths(): ReadonlySet<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
  } catch {
    return new Set();
  }
}

export function markDemo(path: string): void {
  const paths = demoPaths();
  if (paths.has(path)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify([...paths, path]));
  } catch {
    /* The card then shows for this window only. */
  }
}

/** One part of the demo: what to try, where it is and its guide page. */
export interface DemoItem {
  label: string;
  text: string;
  page: string;
  place?: Place;
}

export const DEMO_ITEMS: readonly DemoItem[] = [
  { label: 'Endpoints and scenarios', text: 'GET /products has a normal, empty, 401, 500 and slow response.', page: 'endpoints', place: 'mocks' },
  { label: 'Scenario conditions', text: 'Searching for "nothing" picks the empty list by itself.', page: 'scenario-conditions', place: 'mocks' },
  { label: 'Data and app users', text: 'Categories, 20 products, orders and the user sam (password sampass).', page: 'data', place: 'mocks' },
  { label: 'Saved requests with tests', text: 'The Shop API collection runs green in Local; Staging and Production hold a secret.', page: 'requests', place: 'runner' },
  { label: 'Traffic', text: 'Every call to the demo shows here, with its response.', page: 'traffic', place: 'traffic' },
  { label: 'Content, realtime and GraphQL', text: 'A banner in English and Arabic, uploads, SSE, a WebSocket chat and GraphQL.', page: 'endpoints', place: 'content' },
  { label: 'Proxy and webhook', text: 'Both are set up and switched off, ready to point at a real server.', page: 'settings-proxy', place: 'settings' },
  { label: 'Snapshot', text: `"${DEMO_SNAPSHOT}" holds the demo as it was made. Reset demo brings it back.`, page: 'export-backend' },
];

/**
 * Makes the demo in one go: a folder (picked on the desktop, `shop-api-demo` on the web), the preset, a start and the
 * "Fresh demo" snapshot. `null` when the person closes the folder picker; a folder that isn't empty is refused.
 */
export async function createDemo(api: Api): Promise<BackendStatus | null> {
  let folder = DEMO_WEB_FOLDER;
  if (api.capabilities.folderPicker) {
    const pick = await api.pickNewFolder();
    if (pick === null) return null;
    if (!pick.empty) throw new Error('Choose an empty folder for the demo.');
    folder = pick.path;
  }
  const created = await api.createBackend(folder, DEMO_NAME, DEMO_PRESET, null);
  markDemo(created.path);
  const running = created.state === 'running' ? created : await api.startBackend(created.path, null);
  await freshSnapshot(api, running.path);
  return running;
}

/** The "Fresh demo" snapshot of a running demo, saved now when it has none yet. */
export async function freshSnapshot(api: Api, path: string): Promise<SnapshotInfo> {
  const { snapshots } = await adminGet<{ snapshots: SnapshotInfo[] }>(api, path, '/snapshots');
  const found = snapshots.find((snapshot) => snapshot.name === DEMO_SNAPSHOT && !snapshot.automatic);
  return found ?? adminSend<SnapshotInfo>(api, path, 'POST', '/snapshots', { name: DEMO_SNAPSHOT });
}

/** Reset demo: restores "Fresh demo" (the engine saves the current state as an automatic snapshot first). */
export async function resetDemo(api: Api, path: string): Promise<void> {
  const { snapshots } = await adminGet<{ snapshots: SnapshotInfo[] }>(api, path, '/snapshots');
  const fresh = snapshots.find((snapshot) => snapshot.name === DEMO_SNAPSHOT && !snapshot.automatic);
  if (fresh === undefined) throw new Error(`The "${DEMO_SNAPSHOT}" snapshot was deleted, so there is nothing to reset to.`);
  await adminSend(api, path, 'POST', `/snapshots/${encodeURIComponent(fresh.id)}/restore`);
}
