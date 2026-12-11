import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useDark } from './useDark';

afterEach(() => {
  delete document.documentElement.dataset.tone;
});
it('AC-1 editor appearance follows the root tone and is dark without one', async () => {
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
  unmount();
});
