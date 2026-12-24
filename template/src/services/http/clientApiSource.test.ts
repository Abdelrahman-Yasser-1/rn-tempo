import { http, HttpResponse } from 'msw';

import { ENV } from '@config/env';
import type * as storageModule from '@services/storage/storage';
import { server } from '@test-utils/msw/server';

import type * as client from './client';
import type * as errors from './errors';

type Client = typeof client;
type StorageModule = typeof storageModule;

/**
 * Runs `use` against a fresh copy of the client and storage: the base URL is chosen once
 * per launch, and the client loads its dev-only modules lazily, so it must be used inside the scope.
 */
async function launch(
  setup: (storage: StorageModule['storage']) => void,
  use: (client: Client) => Promise<void> | void,
): Promise<void> {
  await jest.isolateModulesAsync(async () => {
    const { initStorage, storage } = jest.requireActual<StorageModule>('@services/storage/storage');
    await initStorage();
    storage.clearAll();
    setup(storage);
    await use(jest.requireActual<Client>('./client'));
  });
}

/** The text that the app shows after a request that got no answer. */
async function failureKey(client: Client): Promise<string> {
  const { getErrorMessageKey } = jest.requireActual<typeof errors>('./errors');
  return client.httpClient.get('/ping').then(() => 'no failure', getErrorMessageKey);
}

describe('API source in the http client', () => {
  test("env: today's behavior (ENV.API_BASE_URL over the network)", async () => {
    server.use(http.get(`${ENV.API_BASE_URL}/ping`, () => HttpResponse.json({ from: 'env' })));

    await launch(
      () => {
        // nothing stored: the build default
      },
      async (client) => {
        expect(client.resolveBaseUrl()).toBe(ENV.API_BASE_URL);
        expect((await client.httpClient.get<{ from: string }>('/ping')).data.from).toBe('env');
      },
    );
  });

  test('env keeps the base URL override', async () => {
    await launch(
      (storage) => {
        storage.setString('app.api-base-url-override', 'https://staging.example.test');
      },
      (client) => {
        expect(client.resolveBaseUrl()).toBe('https://staging.example.test');
      },
    );
  });

  test('backend: requests go to http://localhost:8555', async () => {
    server.use(
      http.get('http://localhost:8555/ping', () => HttpResponse.json({ from: 'backend' })),
    );

    await launch(
      (storage) => {
        storage.setString('app.api-source', 'backend');
      },
      async (client) => {
        expect(client.resolveBaseUrl()).toBe('http://localhost:8555');
        expect((await client.httpClient.get<{ from: string }>('/ping')).data.from).toBe('backend');
      },
    );
  });

  test.each([
    ['the address of the build', ENV.API_BASE_URL, undefined],
    ['the address of the debug menu', 'http://localhost:8555', 'backend'],
  ])('AC-D-2: a backend on this computer that does not answer: %s', async (_, url, source) => {
    server.use(http.get(`${url}/ping`, () => HttpResponse.error()));

    await launch(
      (storage) => {
        if (source !== undefined) {
          storage.setString('app.api-source', source);
        }
      },
      async (client) => {
        expect(await failureKey(client)).toBe('networkDevBackend');
      },
    );
  });

  test('a network failure anywhere else keeps the usual offline message', async () => {
    server.use(http.get('https://staging.example.test/ping', () => HttpResponse.error()));

    await launch(
      (storage) => {
        storage.setString('app.api-base-url-override', 'https://staging.example.test');
      },
      async (client) => {
        expect(await failureKey(client)).toBe('network');
      },
    );
  });

  test('backend uses the stored URL, and beats the base URL override', async () => {
    server.use(http.get('https://192.168.1.20:8555/ping', () => HttpResponse.json({ ok: true })));

    await launch(
      (storage) => {
        storage.setString('app.api-source', 'backend');
        storage.setString('app.backend-url', 'https://192.168.1.20:8555');
        storage.setString('app.api-base-url-override', 'https://staging.example.test');
      },
      async (client) => {
        expect(client.resolveBaseUrl()).toBe('https://192.168.1.20:8555');
        expect((await client.httpClient.get<{ ok: boolean }>('/ping')).data.ok).toBe(true);
      },
    );
  });
});
