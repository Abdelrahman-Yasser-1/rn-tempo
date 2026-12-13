import type { RunnerRequest } from '../api/admin-api.gen';
import { loadDrafts, newTab, saveDrafts, suggestedName } from '../requests/model';

/**
 * Adds the request as a new open tab of Requests and makes it the active one. Requests reads its open tabs from this
 * store when it opens, so going to the Requests place next shows it. Nothing is saved to a collection.
 */
export function openInRequests(backend: string, request: RunnerRequest): void {
  const drafts = loadDrafts(backend);
  const tab = newTab({ request }, suggestedName(request));
  saveDrafts(backend, { tabs: [...drafts.tabs, tab], active: tab.id });
}
