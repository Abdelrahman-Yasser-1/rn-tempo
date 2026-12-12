import type { Area, Place } from '../yard/signalStore';
import type { UsageFlag } from './usage';

/** Where "Show me" goes: a backend's place or an area of the rail, and the guide page it opens beside it. */
export type ShowTarget = Readonly<{ page: string; place?: Place; area?: Area }>;
export type ChecklistItem = Readonly<{ flag: UsageFlag; label: string; target: ShowTarget; built: boolean }>;
export type ChecklistLevel = Readonly<{ name: string; items: readonly ChecklistItem[] }>;

/**
 * The Get started checklist (T17.J4), by level. `built: false` keeps an item off Home until its screen exists (no
 * "soon" placeholders); the phase that builds the screen sets it to true and records the flag with `markUsed`.
 */
export const CHECKLIST: readonly ChecklistLevel[] = [
  { name: 'Basics', items: [
    { flag: 'project', label: 'Create or open a project', target: { page: 'home' }, built: true },
    { flag: 'connect-app', label: 'Connect your app', target: { page: 'connect' }, built: true },
    { flag: 'trust-https', label: 'Trust HTTPS on a device', target: { page: 'troubleshoot-https-trust' }, built: true },
    { flag: 'switch-scenario', label: 'Switch a scenario', target: { page: 'endpoints', place: 'mocks' }, built: true },
    { flag: 'send-request', label: 'Send a request', target: { page: 'requests', place: 'runner' }, built: true },
  ] },
  { name: 'Testing', items: [
    { flag: 'save-collection', label: 'Save a request to a collection', target: { page: 'requests', place: 'runner' }, built: true },
    { flag: 'add-test', label: 'Add a test', target: { page: 'requests', place: 'runner' }, built: true },
    { flag: 'run-collection', label: 'Run the collection', target: { page: 'requests', place: 'runner' }, built: false },
    { flag: 'env-secret', label: 'Use an environment secret', target: { page: 'requests', place: 'runner' }, built: true },
  ] },
  { name: 'Observe and simulate', items: [
    { flag: 'replay', label: 'Replay a request from Traffic', target: { page: 'traffic', place: 'traffic' }, built: false },
    { flag: 'save-as-scenario', label: 'Save a response as a scenario', target: { page: 'requests', place: 'runner' }, built: true },
    { flag: 'simulate-offline', label: 'Simulate offline', target: { page: 'settings', place: 'settings' }, built: true },
    { flag: 'proxy-record', label: 'Record with the proxy', target: { page: 'settings-proxy-record', place: 'settings' }, built: false },
  ] },
  { name: 'Power', items: [
    { flag: 'snapshot', label: 'Take and restore a snapshot', target: { page: 'settings', place: 'settings' }, built: true },
    { flag: 'mcp', label: 'Connect an AI agent', target: { page: 'ai-agents', area: 'agents' }, built: true },
    { flag: 'share', label: 'Share a link', target: { page: 'share-a-backend', area: 'share' }, built: false },
    { flag: 'export-openapi', label: 'Export OpenAPI', target: { page: 'export-backend', place: 'mocks' }, built: true },
  ] },
];

/** The levels with only the items that are built, and levels left empty dropped. */
export function builtChecklist(levels: readonly ChecklistLevel[] = CHECKLIST): readonly ChecklistLevel[] {
  return levels.map((level) => ({ ...level, items: level.items.filter((item) => item.built) })).filter((level) => level.items.length > 0);
}
