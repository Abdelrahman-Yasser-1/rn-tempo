import { onlineManager } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';

import { ENV } from '@config/env';
import { queryClient } from '@services/http/queryClient';
import { DEFAULT_APP_CONFIG } from '@services/remote-config/appConfig';
import { APP_CONFIG_QUERY_KEY } from '@services/remote-config/remoteConfig';
import { server } from '@test-utils/msw/server';

import { initRemoteConfig } from './initRemoteConfig';

const url = `${ENV.API_BASE_URL}${ENV.APP_CONFIG_PATH}`;
const withMaintenance = (isOn: boolean) => ({
  ...DEFAULT_APP_CONFIG,
  maintenance: { enabled: isOn },
});

// Retry on the maintenance screen runs the startup steps again.
test('asks the server again on every run', async () => {
  server.use(http.get(url, () => HttpResponse.json(withMaintenance(true))));
  await expect(initRemoteConfig()).resolves.toEqual(withMaintenance(true));

  server.use(http.get(url, () => HttpResponse.json(withMaintenance(false))));
  await expect(initRemoteConfig()).resolves.toEqual(withMaintenance(false));
});

test('AC-18: starts at once with the defaults when the phone has no connection', async () => {
  server.use(http.get(url, () => HttpResponse.error()));
  onlineManager.setOnline(false);
  try {
    await expect(initRemoteConfig()).resolves.toEqual(DEFAULT_APP_CONFIG);
  } finally {
    onlineManager.setOnline(true);
  }
});

test('AC-18: asks again later when it has only the defaults', async () => {
  server.use(http.get(url, () => HttpResponse.error()));
  await initRemoteConfig();
  expect(queryClient.getQueryState(APP_CONFIG_QUERY_KEY)?.isInvalidated).toBe(true);

  server.use(http.get(url, () => HttpResponse.json(withMaintenance(false))));
  await initRemoteConfig();
  expect(queryClient.getQueryState(APP_CONFIG_QUERY_KEY)?.isInvalidated).toBe(false);
});
