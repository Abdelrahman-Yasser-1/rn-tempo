import { waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';
import { Platform } from 'react-native';

import { ENV } from '@config/env';
import { server } from '@test-utils/msw/server';
import { renderHookWithProviders } from '@test-utils/renderWithProviders';
import { mockAppConfig } from '@test-utils/seed';

import { APP_CONFIG_QUERY_KEY } from './remoteConfig';
import { useStoreUrl } from './useStoreUrl';

describe('useStoreUrl', () => {
  test.each(['ios', 'android'] as const)('AC-10: gives the page of the store on %s', async (os) => {
    jest.replaceProperty(Platform, 'OS', os);
    const { result } = await renderHookWithProviders(() => useStoreUrl());
    await waitFor(() => {
      expect(result.current).toBe(mockAppConfig.storeUrls[os]);
    });
  });

  test('AC-10: gives nothing while the app is in no store', async () => {
    server.use(
      http.get(`${ENV.API_BASE_URL}${ENV.APP_CONFIG_PATH}`, () =>
        HttpResponse.json({ ...mockAppConfig, storeUrls: { ios: '', android: '' } }),
      ),
    );
    const { result, queryClient } = await renderHookWithProviders(() => useStoreUrl());
    await waitFor(() => {
      expect(queryClient.getQueryState(APP_CONFIG_QUERY_KEY)?.status).toBe('success');
    });
    expect(result.current).toBeUndefined();
  });
});
