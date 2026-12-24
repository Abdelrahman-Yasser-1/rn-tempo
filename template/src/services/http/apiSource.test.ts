import { initStorage, storage } from '@services/storage/storage';

import {
  API_SOURCE_KEY,
  BACKEND_URL_KEY,
  DEFAULT_BACKEND_URL,
  isApiSource,
  isLocalAddress,
  readApiSource,
  readBackendUrl,
  writeApiSource,
  writeBackendUrl,
} from './apiSource';

beforeAll(async () => {
  await initStorage();
});

beforeEach(() => {
  storage.clearAll();
});

describe('apiSource storage', () => {
  test('uses the documented MMKV keys', () => {
    expect(API_SOURCE_KEY).toBe('app.api-source');
    expect(BACKEND_URL_KEY).toBe('app.backend-url');
  });

  test('defaults to env, and ignores a stored value that is not a source', () => {
    expect(readApiSource()).toBe('env');
    storage.setString(API_SOURCE_KEY, 'nonsense');
    expect(readApiSource()).toBe('env');
  });

  test('stores backend, and removes the key for env', () => {
    writeApiSource('backend');
    expect(readApiSource()).toBe('backend');
    writeApiSource('env');
    expect(storage.getString(API_SOURCE_KEY)).toBeUndefined();
  });

  test('knows which values are sources', () => {
    expect(['env', 'backend'].every(isApiSource)).toBe(true);
    expect(isApiSource('prod')).toBe(false);
    expect(isApiSource(undefined)).toBe(false);
  });

  test('a stored backend URL wins, trimmed; an empty one restores the default', () => {
    expect(readBackendUrl()).toBe(DEFAULT_BACKEND_URL);
    writeBackendUrl('  https://192.168.1.20:8555  ');
    expect(readBackendUrl()).toBe('https://192.168.1.20:8555');
    writeBackendUrl('   ');
    expect(storage.getString(BACKEND_URL_KEY)).toBeUndefined();
    expect(readBackendUrl()).toBe(DEFAULT_BACKEND_URL);
  });
});

describe('isLocalAddress', () => {
  test.each([
    'http://localhost:8555',
    'http://127.0.0.1:4000/api/v1',
    'https://10.0.2.2:8555',
    'https://192.168.1.20:8555',
    'https://172.20.10.2:8555',
    'https://my-mac.local:8555',
  ])('%s is on the network of the developer', (url) => {
    expect(isLocalAddress(url)).toBe(true);
  });

  test.each([
    'https://api.example.com',
    'https://localhost.example.com',
    'https://172.32.0.1',
    'https://mockrain.example.com/b/localhost',
  ])('%s is not', (url) => {
    expect(isLocalAddress(url)).toBe(false);
  });
});
