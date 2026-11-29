import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useStudioTheme } from './useStudioTheme';

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.tone;
});
afterEach(() => {
  vi.unstubAllGlobals();
});
it('AC-1 explicit themes persist, System clears the override and follows OS changes', () => {
  let change: (() => void) | undefined;
  const media = {
    matches: false,
    addEventListener: (_type: string, handler: () => void) => {
      change = handler;
    },
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal('matchMedia', () => media);
  const view = renderHook(useStudioTheme);
  act(() => {
    view.result.current.setTheme('dark');
  });
  expect(document.documentElement.dataset.tone).toBe('dark');
  expect(localStorage.getItem('studio.theme.v1')).toBe('dark');
  act(() => {
    view.result.current.setTheme('system');
  });
  expect(localStorage.getItem('studio.theme.v1')).toBeNull();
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
