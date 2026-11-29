import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useDark } from './useDark';

afterEach(() => {
  delete document.documentElement.dataset.tone;
  vi.unstubAllGlobals();
});
it('AC-1 editor appearance respects explicit Studio tones and follows system only without an override', async () => {
  const listeners = new Set<() => void>();
  const media = {
    matches: true,
    addEventListener: (_: string, callback: () => void) => {
      listeners.add(callback);
    },
    removeEventListener: (_: string, callback: () => void) => {
      listeners.delete(callback);
    },
  };
  vi.stubGlobal('matchMedia', () => media);
  document.documentElement.dataset.tone = 'light';
  const { result, unmount } = renderHook(useDark);
  expect(result.current).toBe(false);
  act(() => {
    document.documentElement.dataset.tone = 'dark';
  });
  await waitFor(() => expect(result.current).toBe(true));
  act(() => {
    document.documentElement.dataset.tone = 'light';
  });
  await waitFor(() => expect(result.current).toBe(false));
  act(() => {
    delete document.documentElement.dataset.tone;
  });
  await waitFor(() => expect(result.current).toBe(true));
  act(() => {
    media.matches = false;
    listeners.forEach((callback) => {
      callback();
    });
  });
  expect(result.current).toBe(false);
  unmount();
  expect(listeners.size).toBe(0);
});
