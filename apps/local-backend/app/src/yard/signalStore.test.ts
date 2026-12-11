import { describe, expect, it } from 'vitest';
import {
  initialSignalState,
  signalReducer,
  loadSignalState,
  saveSignalState,
  SIGNAL_STORAGE_KEY,
} from './signalStore';

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}
describe('Signal navigation', () => {
  it('AC-1 remembers places, expands opened backends and caps recents at eight', () => {
    let state = initialSignalState();
    for (let i = 0; i < 10; i++) state = signalReducer(state, { type: 'open', backend: String(i) });
    state = signalReducer(state, { type: 'place', place: 'traffic' });
    state = signalReducer(state, { type: 'home' });
    state = signalReducer(state, { type: 'open', backend: '9' });
    expect(state.route).toEqual({ kind: 'place', backend: '9', place: 'traffic' });
    expect(state.expanded).toContain('9');
    expect(state.recentBackends).toEqual(['9', '8', '7', '6', '5', '4', '3', '2']);
  });
  it('AC-2 toggles, collapses and forgets all backend navigation', () => {
    let state = signalReducer(initialSignalState(), { type: 'open', backend: 'shop' });
    state = signalReducer(state, { type: 'toggleSidebar', automaticVisible: false });
    expect(state.sidebarVisible).toBe(true);
    state = signalReducer(state, { type: 'expand', backend: 'shop', open: false });
    expect(state.expanded).toEqual([]);
    state = signalReducer(state, { type: 'forget', backend: 'shop' });
    expect(state.route).toEqual({ kind: 'home' });
    expect(state.lastPlace).toEqual({});
    expect(state.recentBackends).toEqual([]);
  });
  it('AC-3 persists and validates every v2 field', () => {
    const storage = memory();
    const state = signalReducer(initialSignalState(), {
      type: 'open',
      backend: 'home',
      place: 'content',
    });
    saveSignalState(state, storage);
    expect(loadSignalState(storage)).toEqual(state);
    for (const invalid of [
      { version: 3 },
      { ...state, route: { kind: 'place', backend: 'x', place: 'bad' } },
      { ...state, route: { kind: 'area', area: 'bad' } },
      { ...state, sidebarVisible: 1 },
      { ...state, expanded: [2] },
      { ...state, recentBackends: Array(9).fill('x') },
      { ...state, lastPlace: { x: 'bad' } },
    ]) {
      storage.setItem(SIGNAL_STORAGE_KEY, JSON.stringify(invalid));
      expect(loadSignalState(storage)).toEqual(initialSignalState());
    }
  });
  it('AC-4 migrates Studio once, distinguishing Home from a backend named home', () => {
    const storage = memory();
    storage.setItem(
      'studio.ui.v1',
      JSON.stringify({ version: 1, activeProject: 'home', recentProjects: ['home', 'shop'] }),
    );
    const state = loadSignalState(storage);
    expect(state.route).toEqual({ kind: 'place', backend: 'home', place: 'mocks' });
    expect(state.recentBackends).toEqual(['home', 'shop']);
    storage.setItem(
      'studio.ui.v1',
      JSON.stringify({ version: 1, activeProject: 'other', recentProjects: [] }),
    );
    expect(loadSignalState(storage)).toEqual(state);
    const other = memory();
    other.setItem(
      'studio.ui.v1',
      JSON.stringify({ version: 1, activeProject: 'studio://home', recentProjects: [] }),
    );
    expect(loadSignalState(other).route).toEqual({ kind: 'home' });
  });
  it('AC-6 keeps version 2 and renames the place names saved before the Night Yard shell (T17.C14)', () => {
    const storage = memory();
    const saved = {
      ...initialSignalState(),
      route: { kind: 'place', backend: 'shop', place: 'data' },
      expanded: ['shop'],
      recentBackends: ['shop', 'blog', 'docs'],
      lastPlace: { shop: 'data', blog: 'endpoints', docs: 'requests', api: 'traffic' },
    };
    storage.setItem(SIGNAL_STORAGE_KEY, JSON.stringify(saved));
    const state = loadSignalState(storage);
    expect(state.version).toBe(2);
    expect(state.route).toEqual({ kind: 'place', backend: 'shop', place: 'content' });
    expect(state.lastPlace).toEqual({ shop: 'content', blog: 'mocks', docs: 'mocks', api: 'traffic' });
    expect(state.recentBackends).toEqual(['shop', 'blog', 'docs']);
  });
  it('AC-7 opens a rail area, keeps it across a reload and leaves place changes to backends', () => {
    const storage = memory();
    let state = signalReducer(initialSignalState(), { type: 'area', area: 'agents' });
    expect(state.route).toEqual({ kind: 'area', area: 'agents' });
    expect(signalReducer(state, { type: 'place', place: 'content' })).toBe(state);
    saveSignalState(state, storage);
    expect(loadSignalState(storage)).toEqual(state);
    state = signalReducer(state, { type: 'open', backend: 'shop' });
    expect(state.route).toEqual({ kind: 'place', backend: 'shop', place: 'mocks' });
  });
  it('AC-5 tolerates malformed JSON and unavailable storage', () => {
    const storage = memory();
    storage.setItem(SIGNAL_STORAGE_KEY, '{');
    expect(loadSignalState(storage)).toEqual(initialSignalState());
    const broken = {
      getItem: () => {
        throw Error('blocked');
      },
      setItem: () => {
        throw Error('full');
      },
    };
    expect(loadSignalState(broken)).toEqual(initialSignalState());
    expect(() => saveSignalState(initialSignalState(), broken)).not.toThrow();
  });
});
