import { CHECKLIST, type ShowTarget } from './checklist';
import type { UsageFlag } from './usage';

/** "Did you know" suggestions for Home (A8, T17.J6), in the order they are offered. Each names the flag that means "tried". */
export const SUGGESTIONS: readonly Readonly<{ flag: UsageFlag; text: string; target: ShowTarget }>[] = [
  { flag: 'switch-scenario', text: 'A scenario can answer only when the request matches, for example when Authorization is missing. Open a route\'s Responses to try it.', target: { page: 'scenario-conditions', place: 'mocks' } },
  { flag: 'save-as-scenario', text: 'Any response in Requests can be saved as a scenario, so your app gets the same response from the mock.', target: { page: 'requests', place: 'runner' } },
  { flag: 'simulate-offline', text: 'Offline in Settings closes every connection, so you can see what your app does with no network.', target: { page: 'settings', place: 'settings' } },
  { flag: 'env-secret', text: 'An environment secret is kept out of the project folder, so saved requests can go into git without it.', target: { page: 'requests', place: 'runner' } },
  { flag: 'mcp', text: 'Claude, Codex or Cursor can change your mocks over MCP, and each batch of changes is one click to undo.', target: { page: 'ai-agents', area: 'agents' } },
  { flag: 'export-openapi', text: 'Mocks can export the backend as an OpenAPI file for your API docs or another tool.', target: { page: 'export-backend', place: 'mocks' } },
];

const built = new Set(CHECKLIST.flatMap((level) => level.items).filter((item) => item.built).map((item) => item.flag));
export const suggestionId = (flag: UsageFlag) => `did-you-know-${flag}`;

/** The one suggestion to show: the first built feature not tried and not dismissed, or none. */
export function pickSuggestion(used: ReadonlySet<UsageFlag>, dismissed: readonly string[]) {
  return SUGGESTIONS.find((item) => built.has(item.flag) && !used.has(item.flag) && !dismissed.includes(suggestionId(item.flag))) ?? null;
}

/** What changed in a version, newest first (A8). K4 writes 1.0's entry; each release adds one. */
export type Release = Readonly<{ version: string; items: readonly Readonly<{ title: string; text: string; page?: string }>[] }>;
export const RELEASES: readonly Release[] = [];
export const WHATS_NEW_SEEN = 'mockyard.whatsnew.seen';

/**
 * The releases to show after an update, once per version. A first launch shows nothing and remembers the newest
 * version (with no notes yet it remembers an empty one), so the next version with notes is shown to that user.
 */
export function releasesToShow(releases: readonly Release[], seen: string | null): readonly Release[] {
  if (seen === null || releases.length === 0) return [];
  const at = releases.findIndex((release) => release.version === seen);
  return at === -1 ? releases.slice(0, 1) : releases.slice(0, at);
}
export function readSeen(): string | null {
  try { return localStorage.getItem(WHATS_NEW_SEEN); } catch { return null; }
}
export function saveSeen(releases: readonly Release[]): void {
  try { localStorage.setItem(WHATS_NEW_SEEN, releases[0]?.version ?? ''); } catch { /* It shows again next launch. */ }
}
