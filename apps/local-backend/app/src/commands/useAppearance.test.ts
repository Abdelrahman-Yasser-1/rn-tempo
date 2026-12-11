import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useAppearance } from './useAppearance';

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.tone;
});
afterEach(() => {
  vi.unstubAllGlobals();
});
it('AC-1 opens dark when nothing is saved, even when the OS is light', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const view = renderHook(useAppearance);
  expect(view.result.current.theme).toBe('dark');
  expect(document.documentElement.dataset.tone).toBe('dark');
  view.unmount();
});
it('AC-1 every theme persists, and System follows OS changes', () => {
  let change: (() => void) | undefined;
  const media = {
    matches: false,
    addEventListener: (_type: string, handler: () => void) => {
      change = handler;
    },
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal('matchMedia', () => media);
  const view = renderHook(useAppearance);
  act(() => {
    view.result.current.setTheme('dark');
  });
  expect(document.documentElement.dataset.tone).toBe('dark');
  expect(localStorage.getItem('studio.theme.v1')).toBe('dark');
  act(() => {
    view.result.current.setTheme('system');
  });
  expect(localStorage.getItem('studio.theme.v1')).toBe('system');
  expect(document.documentElement.dataset.tone).toBe('light');
  act(() => {
    media.matches = true;
    change?.();
  });
  expect(document.documentElement.dataset.tone).toBe('dark');
  act(() => {
    view.result.current.toggleTheme();
  });
  expect(document.documentElement.dataset.tone).toBe('light');
  view.unmount();
  expect(media.removeEventListener).toHaveBeenCalledOnce();
});
