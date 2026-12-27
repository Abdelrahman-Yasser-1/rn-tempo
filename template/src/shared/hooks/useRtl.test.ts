import { renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { I18nManager } from 'react-native';

import { RtlContext, useRtl } from './useRtl';

describe('useRtl', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('is false for a left-to-right layout', async () => {
    jest.replaceProperty(I18nManager, 'isRTL', false);
    const { result } = await renderHook(() => useRtl());
    expect(result.current).toBe(false);
  });

  it('is true for a right-to-left layout', async () => {
    jest.replaceProperty(I18nManager, 'isRTL', true);
    const { result } = await renderHook(() => useRtl());
    expect(result.current).toBe(true);
  });

  it.each([true, false])(
    'AC-3: follows a part of the screen with its own direction (%s)',
    async (isRtl) => {
      jest.replaceProperty(I18nManager, 'isRTL', !isRtl);
      const wrapper = ({ children }: Readonly<{ children: ReactNode }>) =>
        createElement(RtlContext, { value: isRtl }, children);
      const { result } = await renderHook(() => useRtl(), { wrapper });
      expect(result.current).toBe(isRtl);
    },
  );
});
