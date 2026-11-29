import { describe, expect, it } from 'vitest';

import {
  HOME,
  initialStudioState,
  projectReducer,
  createStoragePersistence,
  loadStudioState,
} from './projectStore';

describe('Studio project store', () => {
  it('AC-5 opens a backend named home independently of the pinned Home tab', () => {
    const state = projectReducer(initialStudioState(), { type: 'open', path: 'home' });
    expect(state.openProjects).toEqual([HOME, 'home']);
    expect(state.activeProject).toBe('home');
  });
  it('AC-1 pins Home first and closing a project preserves its UI state', () => {
    let state = projectReducer(initialStudioState(), { type: 'open', path: '/a' });
    state = projectReducer(state, { type: 'section', path: '/a', section: 'data' });
    state = projectReducer(state, { type: 'environment', path: '/a', value: 'Local' });
    state = projectReducer(state, { type: 'open', path: '/b' });
    state = projectReducer(state, { type: 'close', ids: [HOME, '/a'] });
    expect(state.openProjects).toEqual([HOME, '/b']);
    state = projectReducer(state, { type: 'open', path: '/a' });
    expect(state.projects['/a']?.section).toBe('data');
    expect(state.projects['/b']?.section).toBe('overview');
    state = projectReducer(state, { type: 'reorderProjects', ids: ['/a', HOME, '/b'] });
    expect(state.openProjects).toEqual([HOME, '/a', '/b']);
    state = projectReducer(state, { type: 'close', ids: ['/a', '/b'] });
    expect(state.activeProject).toBe(HOME);
  });

  it('AC-2 remembers each project history, truncates forward history and skips closed tabs', () => {
    let state = projectReducer(initialStudioState(), { type: 'open', path: '/a' });
    state = projectReducer(state, { type: 'section', path: '/a', section: 'data' });
    state = projectReducer(state, { type: 'section', path: '/a', section: 'users' });
    state = projectReducer(state, { type: 'history', path: '/a', delta: -1 });
    expect(state.projects['/a']?.section).toBe('data');
    state = projectReducer(state, { type: 'section', path: '/a', section: 'media' });
    expect(state.projects['/a']?.history).toEqual(['overview', 'data', 'media']);
    state = projectReducer(state, { type: 'closeTabs', path: '/a', ids: ['media', 'data'] });
    expect(state.projects['/a']?.section).toBe('overview');
    expect(state.projects['/a']?.history).toEqual(['overview']);
  });

  it('AC-3 guards unavailable, corrupt and throwing persistence', () => {
    const denied = createStoragePersistence(() => {
      throw new Error('denied');
    });
    expect(loadStudioState(denied)).toEqual(initialStudioState());
    expect(() => denied.save(initialStudioState())).not.toThrow();
    for (const value of [
      'broken',
      '{"version":1}',
      '{"version":1,"openProjects":["home"],"activeProject":"missing","projects":{}}',
    ]) {
      const storage = createStoragePersistence(() => ({
        getItem: () => value,
        setItem: () => undefined,
      }));
      expect(loadStudioState(storage)).toEqual(initialStudioState());
    }
  });

  it('AC-4 round trips project state and clamps persisted pane sizes', () => {
    let raw = '';
    const persistence = createStoragePersistence(() => ({
      getItem: () => raw || null,
      setItem: (_key, value) => {
        raw = value;
      },
    }));
    let state = projectReducer(initialStudioState(), { type: 'open', path: '/a' });
    state = projectReducer(state, { type: 'size', path: '/a', panel: 'sidebar', value: 999 });
    state = projectReducer(state, { type: 'rightPanel', path: '/a', value: 'Code' });
    state = projectReducer(state, { type: 'drawer', path: '/a', value: 'Console' });
    persistence.save(state);
    expect(loadStudioState(persistence)).toEqual(state);
    expect(state.projects['/a']?.sizes.sidebar).toBe(40);
  });
});

it('AC-6 records eight recent projects, retains closed entries and migrates old persistence', () => {
  let state = initialStudioState();
  for (let i = 0; i < 10; i++) state = projectReducer(state, { type: 'open', path: `/p${i}` });
  expect(state.recentProjects).toEqual(['/p9', '/p8', '/p7', '/p6', '/p5', '/p4', '/p3', '/p2']);
  state = projectReducer(state, { type: 'close', ids: ['/p9'] });
  expect(state.recentProjects[0]).toBe('/p9');
  state = projectReducer(state, { type: 'open', path: '/p3' });
  expect(state.recentProjects[0]).toBe('/p3');
  state = projectReducer(state, { type: 'remove', ids: ['/p3'] });
  expect(state.recentProjects).not.toContain('/p3');
  expect(state.openProjects).not.toContain('/p3');
  const old = { ...state, recentProjects: undefined };
  expect(loadStudioState({ load: () => old, save: () => undefined }).recentProjects).toEqual([]);
});

it('AC-7 sanitizes persisted recents and rejects malformed entries', () => {
  let state = initialStudioState();
  for (let i = 0; i < 10; i++) state = projectReducer(state, { type: 'open', path: `/p${i}` });
  const load = (recentProjects: unknown) =>
    loadStudioState({ load: () => ({ ...state, recentProjects }), save: () => undefined });
  expect(
    load(['/p0', '/p0', ...Array.from({ length: 10 }, (_, i) => `/p${i}`)]).recentProjects,
  ).toEqual(['/p0', '/p1', '/p2', '/p3', '/p4', '/p5', '/p6', '/p7']);
  for (const malformed of [null, 'invalid', [HOME], [42]])
    expect(load(malformed)).toEqual(initialStudioState());
});

it('AC-8 previews each newly opened section, promotes it and closes back through visited tabs', () => {
  let state = projectReducer(initialStudioState(), { type: 'open', path: '/a' });
  state = projectReducer(state, { type: 'section', path: '/a', section: 'data' });
  state = projectReducer(state, { type: 'section', path: '/a', section: 'requests' });
  expect(state.projects['/a']?.tabs).toEqual(['overview', 'data', 'requests']);
  expect(state.projects['/a']?.previews).toEqual(['data', 'requests']);
  state = projectReducer(state, { type: 'permanent', path: '/a', section: 'data' });
  expect(state.projects['/a']?.previews).toEqual(['requests']);
  state = projectReducer(state, { type: 'history', path: '/a', delta: -1 });
  state = projectReducer(state, { type: 'closeTabs', path: '/a', ids: ['data'] });
  expect(state.projects['/a']?.section).toBe('overview');
  expect(state.projects['/a']?.tabs).toEqual(['overview', 'requests']);
});
