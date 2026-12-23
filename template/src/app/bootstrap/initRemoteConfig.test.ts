import { http, HttpResponse } from 'msw';

import { ENV } from '@config/env';
import { DEFAULT_APP_CONFIG } from '@services/remote-config/appConfig';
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
