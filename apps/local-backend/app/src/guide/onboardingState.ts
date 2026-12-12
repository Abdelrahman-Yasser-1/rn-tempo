import { useEffect, useState } from 'react';
import type { BackendStatus } from '../api/types';
import type { Framework } from '../lib/snippets';

/**
 * First-run setup (T17.J2), kept on this computer only. `step` is where it was left, so Home can resume it; `done` is
 * set by Finish or Skip. `framework` sets the default snippet in Connect.
 */
export type OnboardingState = Readonly<{ step: number; done: boolean; framework: Framework | null }>;
export const ONBOARDING_STEPS = ['Welcome', 'Your framework', 'HTTPS', 'Connect your app', 'Next steps'] as const;

const KEY = 'mockyard.onboarding';
const EVENT = 'mockyard.onboarding.changed';

/** The choices on the framework step, each with the snippet it picks. Web defaults to Vite, other to curl. */
export const FRAMEWORK_CHOICES: readonly { id: Framework; label: string }[] = [
  { id: 'web-vite', label: 'Web' },
  { id: 'react-native', label: 'React Native / Expo' },
  { id: 'flutter', label: 'Flutter' },
  { id: 'swift', label: 'iOS' },
  { id: 'kotlin', label: 'Android' },
  { id: 'curl', label: 'Other' },
];
const FRAMEWORK_IDS = new Set<string>(FRAMEWORK_CHOICES.map((choice) => choice.id));

/** The saved state, or `null` when setup has never started. */
export function readOnboarding(): OnboardingState | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (typeof value !== 'object' || value === null) return null;
    const { step, done, framework } = value as Record<string, unknown>;
    return {
      step: typeof step === 'number' && Number.isInteger(step) ? Math.min(Math.max(step, 0), ONBOARDING_STEPS.length - 1) : 0,
      done: done === true,
      framework: typeof framework === 'string' && FRAMEWORK_IDS.has(framework) ? (framework as Framework) : null,
    };
  } catch {
    return null;
  }
}

export function saveOnboarding(change: Partial<OnboardingState>): OnboardingState {
  const next = { step: 0, done: false, framework: null, ...readOnboarding(), ...change };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Then setup lasts for this window only. */ }
  window.dispatchEvent(new CustomEvent(EVENT));
  return next;
}

/** The framework picked during setup, for Connect's snippet. */
export const preferredFramework = (): Framework | null => readOnboarding()?.framework ?? null;

/**
 * Whether Home shows setup: it opens by itself on a first run (never started and no backends yet), and stays until
 * Finish or Skip. A person who already has backends sees it only after choosing Set up from Home.
 */
export function showsOnboarding(state: OnboardingState | null, backends: readonly BackendStatus[] | undefined): boolean {
  if (state !== null) return !state.done;
  return backends !== undefined && backends.length === 0;
}

/** The backend setup works with: a running one first, the first in the list otherwise. */
export const setupBackend = (backends: readonly BackendStatus[]): BackendStatus | undefined =>
  backends.find((backend) => backend.state === 'running') ?? backends[0];

/** "GET /api/v1/products" from a logged request URL, without its origin or query. */
export function callLine(method: string, url: string): string {
  let path = url;
  try { path = new URL(url, 'http://local').pathname; } catch { /* keep the URL as it came */ }
  return `${method} ${path}`;
}

/** The saved setup state, updated when any part of the app changes it. */
export function useOnboarding(): OnboardingState | null {
  const [state, setState] = useState(readOnboarding);
  useEffect(() => {
    const update = () => { setState(readOnboarding()); };
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', update);
    return () => { window.removeEventListener(EVENT, update); window.removeEventListener('storage', update); };
  }, []);
  return state;
}
