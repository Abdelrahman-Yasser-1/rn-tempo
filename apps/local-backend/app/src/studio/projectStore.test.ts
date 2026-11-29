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
    expect(state.projects['/b']?.section).toBe('endpoints');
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
    expect(state.projects['/a']?.history).toEqual(['endpoints', 'data', 'media']);
    state = projectReducer(state, { type: 'closeTabs', path: '/a', ids: ['media', 'data'] });
    expect(state.projects['/a']?.section).toBe('endpoints');
    expect(state.projects['/a']?.history).toEqual(['endpoints']);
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
