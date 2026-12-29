import { delay, http, HttpResponse } from 'msw';

import { ENV } from '@config/env';
import { initI18nInstance } from '@services/i18n/i18n';
import { tokenStore } from '@services/secure-storage/tokenStore';
import * as pinning from '@services/security/pinning/pinning'; // @tempo-feature:ssl-pinning
import { STORAGE_KEYS } from '@services/storage/keys';
import { initStorage, storage } from '@services/storage/storage';
import { server } from '@test-utils/msw/server';

import { httpClient, resetBaseUrlCache, setUnauthorizedHandler } from './client';

type Seen = { authorization: string | null; language: string | null; requestId: string | null };

function captureHeaders(path: string): { seen: Seen[] } {
  const seen: Seen[] = [];
  server.use(
    http.get(`${ENV.API_BASE_URL}${path}`, ({ request }) => {
      seen.push({
        authorization: request.headers.get('authorization'),
        language: request.headers.get('accept-language'),
        requestId: request.headers.get('x-request-id'),
      });
      return HttpResponse.json({ ok: true });
    }),
  );
  return { seen };
}

beforeAll(async () => {
  await initStorage();
  await initI18nInstance('en');
});

beforeEach(async () => {
  storage.clearAll();
  resetBaseUrlCache();
  await tokenStore.clear();
});

describe('httpClient request interceptor', () => {
  test('AC-4: attaches the bearer token from the in-memory token store', async () => {
    await tokenStore.setTokens({ accessToken: 'tok-1', refreshToken: 'ref-1' });
    const { seen } = captureHeaders('/ping');

    await httpClient.get('/ping');

    expect(seen[0]?.authorization).toBe('Bearer tok-1');
  });

  test('AC-4: sends no Authorization header when signed out', async () => {
    const { seen } = captureHeaders('/ping');

    await httpClient.get('/ping');

    expect(seen[0]?.authorization).toBeNull();
  });

  test('AC-4: sends Accept-Language and a unique x-request-id', async () => {
    await initI18nInstance('ar');
    const { seen } = captureHeaders('/ping');

    await httpClient.get('/ping');
    await httpClient.get('/ping');
    await initI18nInstance('en');

    expect(seen[0]?.language).toBe('ar');
    expect(seen[0]?.requestId).toMatch(/^[\da-f]{16}$/);
    expect(seen[0]?.requestId).not.toBe(seen[1]?.requestId);
  });

  test('AC-4: uses the stored base URL override in non-prod builds', async () => {
    storage.setString(STORAGE_KEYS.apiBaseUrlOverride, 'https://staging.example.test');
    server.use(
      http.get('https://staging.example.test/ping', () => HttpResponse.json({ from: 'override' })),
    );

    const response = await httpClient.get<{ from: string }>('/ping');

    expect(response.data.from).toBe('override');
  });
});
// @tempo-feature:ssl-pinning:start

describe('httpClient pinning gate', () => {
  test('AC-6: blocks requests until pinning is ready when pinning is enabled', async () => {
    jest.replaceProperty(ENV, 'SSL_PINNING_ENABLED', true);
    const { seen } = captureHeaders('/ping');

    await expect(httpClient.get('/ping')).rejects.toMatchObject({
      code: 'UNKNOWN',
      message: expect.stringContaining('CERT_PINNING_NOT_READY') as string,
    });

    expect(seen).toHaveLength(0);
    jest.restoreAllMocks();
  });
});
// @tempo-feature:ssl-pinning:end

describe('httpClient token refresh', () => {
  const unauthorized = jest.fn();
  let refreshCalls = 0;

  beforeEach(async () => {
    unauthorized.mockClear();
    refreshCalls = 0;
    setUnauthorizedHandler(unauthorized);
    await tokenStore.setTokens({ accessToken: 'old', refreshToken: 'ref-old' });
  });

  afterAll(() => {
    setUnauthorizedHandler(undefined);
  });

  const protectedHandler = (calls: string[]) =>
    http.get(`${ENV.API_BASE_URL}/secure`, ({ request }) => {
      const auth = request.headers.get('authorization') ?? '';
      calls.push(auth);
      return auth === 'Bearer new'
        ? HttpResponse.json({ ok: true })
        : HttpResponse.json({ message: 'expired' }, { status: 401 });
    });

  const refreshHandler = (status = 200) =>
    http.post(`${ENV.API_BASE_URL}/auth/refresh`, async () => {
      refreshCalls += 1;
      await delay(20);
      return status === 200
        ? HttpResponse.json({ accessToken: 'new', refreshToken: 'ref-new' })
        : HttpResponse.json({ message: 'bad refresh token' }, { status });
    });

  test('AC-4: a 401 refreshes the token and replays the request once', async () => {
    const calls: string[] = [];
    server.use(protectedHandler(calls), refreshHandler());

    const response = await httpClient.get<{ ok: boolean }>('/secure');

    expect(response.data.ok).toBe(true);
    expect(calls).toEqual(['Bearer old', 'Bearer new']);
    expect(refreshCalls).toBe(1);
    expect(tokenStore.getRefreshToken()).toBe('ref-new');
    expect(unauthorized).not.toHaveBeenCalled();
  });

  test('AC-4: concurrent 401s trigger exactly one refresh call', async () => {
    const calls: string[] = [];
    server.use(protectedHandler(calls), refreshHandler());

    const results = await Promise.all([
      httpClient.get('/secure'),
      httpClient.get('/secure'),
      httpClient.get('/secure'),
    ]);

    expect(results.every((result) => result.status === 200)).toBe(true);
    expect(refreshCalls).toBe(1);
    expect(calls.filter((value) => value === 'Bearer new')).toHaveLength(3);
  });

  test('AC-4: a failed refresh calls the unauthorized handler and rejects', async () => {
    const calls: string[] = [];
    server.use(protectedHandler(calls), refreshHandler(401));

    await expect(httpClient.get('/secure')).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
    });

    expect(unauthorized).toHaveBeenCalledTimes(1);
    expect(refreshCalls).toBe(1);
  });

  test('a server error during refresh rejects as SERVER and keeps the session', async () => {
    const calls: string[] = [];
    server.use(protectedHandler(calls), refreshHandler(500));

    await expect(httpClient.get('/secure')).rejects.toMatchObject({ code: 'SERVER', status: 500 });

    expect(unauthorized).not.toHaveBeenCalled();
    expect(tokenStore.getAccessToken()).toBe('old');
    expect(tokenStore.getRefreshToken()).toBe('ref-old');
  });

  test('a network error during refresh rejects as NETWORK and keeps the session', async () => {
    const calls: string[] = [];
    server.use(
      protectedHandler(calls),
      http.post(`${ENV.API_BASE_URL}/auth/refresh`, () => {
        refreshCalls += 1;
        return HttpResponse.error();
      }),
    );

    await expect(httpClient.get('/secure')).rejects.toMatchObject({ code: 'NETWORK' });

    expect(refreshCalls).toBe(1);
    expect(unauthorized).not.toHaveBeenCalled();
    expect(tokenStore.getRefreshToken()).toBe('ref-old');
  });

  test('a malformed refresh response signs out', async () => {
    const calls: string[] = [];
    server.use(
      protectedHandler(calls),
      http.post(`${ENV.API_BASE_URL}/auth/refresh`, () => {
        refreshCalls += 1;
        return HttpResponse.json({ accessToken: 'new' });
      }),
    );

    await expect(httpClient.get('/secure')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });

    expect(refreshCalls).toBe(1);
    expect(unauthorized).toHaveBeenCalledTimes(1);
  });

  /** Answers the refresh only after `change` ran, like a slow network would. */
  const refreshDuring = (change: () => Promise<void>, status = 200) =>
    http.post(`${ENV.API_BASE_URL}/auth/refresh`, async () => {
      refreshCalls += 1;
      await change();
      return status === 200
        ? HttpResponse.json({ accessToken: 'late', refreshToken: 'ref-late' })
        : HttpResponse.json({ message: 'bad refresh token' }, { status });
    });

  test('a refresh cannot replay the previous person’s request as the next person', async () => {
    const calls: string[] = [];
    server.use(
      protectedHandler(calls),
      refreshDuring(async () => {
        await tokenStore.clear();
        await tokenStore.setTokens({ accessToken: 'new', refreshToken: 'ref-new' });
      }),
    );
    await expect(httpClient.get('/secure')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(calls).toHaveLength(1);
    expect(unauthorized).not.toHaveBeenCalled();
  });

  test('signing out during a refresh does not bring the tokens back', async () => {
    const calls: string[] = [];
    server.use(
      protectedHandler(calls),
      refreshDuring(() => tokenStore.clear()),
    );

    await expect(httpClient.get('/secure')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });

    expect(tokenStore.hasTokens()).toBe(false);
    expect(calls).toEqual(['Bearer old']);
    expect(unauthorized).not.toHaveBeenCalled();
  });

  test.each([200, 401])(
    'new tokens that arrive during a refresh win over its answer (%s)',
    async (status) => {
      const calls: string[] = [];
      server.use(
        protectedHandler(calls),
        refreshDuring(
          () => tokenStore.setTokens({ accessToken: 'new', refreshToken: 'ref-new' }),
          status,
        ),
      );

      const response = await httpClient.get<{ ok: boolean }>('/secure');

      expect(response.data.ok).toBe(true);
      expect(calls).toEqual(['Bearer old', 'Bearer new']);
      expect(tokenStore.getRefreshToken()).toBe('ref-new');
      expect(unauthorized).not.toHaveBeenCalled();
    },
  );

  test('concurrent 401s share one transient refresh failure without signing out', async () => {
    const calls: string[] = [];
    server.use(protectedHandler(calls), refreshHandler(503));

    const results = await Promise.allSettled([
      httpClient.get('/secure'),
      httpClient.get('/secure'),
      httpClient.get('/secure'),
    ]);

    for (const result of results) {
      expect(result).toMatchObject({ status: 'rejected', reason: { code: 'SERVER' } });
    }
    expect(refreshCalls).toBe(1);
    expect(unauthorized).not.toHaveBeenCalled();
    expect(tokenStore.getRefreshToken()).toBe('ref-old');
  });

  test('AC-4: with no refresh token a 401 signs out without calling the refresh endpoint', async () => {
    jest.spyOn(tokenStore, 'getRefreshToken').mockReturnValue(null);
    server.use(
      http.get(`${ENV.API_BASE_URL}/secure`, () => HttpResponse.json({}, { status: 401 })),
      refreshHandler(),
    );

    await expect(httpClient.get('/secure')).rejects.toBeDefined();

    expect(refreshCalls).toBe(0);
    expect(unauthorized).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  });
  // @tempo-feature:ssl-pinning:start

  test('a refresh blocked by pinning rejects without reaching the network or signing out', async () => {
    jest.replaceProperty(ENV, 'SSL_PINNING_ENABLED', true);
    // The original request passes the gate; the refresh that follows does not.
    jest.spyOn(pinning, 'isPinningReady').mockReturnValueOnce(true).mockReturnValue(false);
    const calls: string[] = [];
    server.use(protectedHandler(calls), refreshHandler());

    await expect(httpClient.get('/secure')).rejects.toMatchObject({
      message: expect.stringContaining('CERT_PINNING_NOT_READY') as string,
    });

    expect(refreshCalls).toBe(0);
    expect(unauthorized).not.toHaveBeenCalled();
    expect(tokenStore.getRefreshToken()).toBe('ref-old');
    jest.restoreAllMocks();
  });
  // @tempo-feature:ssl-pinning:end

  test('AC-4: a replayed request that is rejected again signs out without looping', async () => {
    server.use(
      http.get(`${ENV.API_BASE_URL}/secure`, () => HttpResponse.json({}, { status: 401 })),
      refreshHandler(),
    );

    await expect(httpClient.get('/secure')).rejects.toBeDefined();

    expect(refreshCalls).toBe(1);
    expect(unauthorized).toHaveBeenCalledTimes(1);
  });

  test('AC-4: an anonymous 401 (e.g. bad login) neither refreshes nor signs out', async () => {
    await tokenStore.clear();
    server.use(
      http.post(`${ENV.API_BASE_URL}/auth/login`, () =>
        HttpResponse.json({ message: 'Invalid credentials' }, { status: 401 }),
      ),
    );

    await expect(httpClient.post('/auth/login', {})).rejects.toBeDefined();

    expect(unauthorized).not.toHaveBeenCalled();
    expect(refreshCalls).toBe(0);
  });

  const loginHandler = () =>
    http.post(`${ENV.API_BASE_URL}/auth/login`, () =>
      HttpResponse.json({ message: 'Invalid credentials' }, { status: 401 }),
    );

  test('a login 401 with a stored token neither refreshes nor signs out and rejects as UNAUTHORIZED', async () => {
    server.use(loginHandler(), refreshHandler());

    await expect(httpClient.post('/auth/login', {})).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
    });

    expect(refreshCalls).toBe(0);
    expect(unauthorized).not.toHaveBeenCalled();
    expect(tokenStore.getRefreshToken()).toBe('ref-old');
  });

  test('a skipped path with a query string is still skipped', async () => {
    server.use(loginHandler(), refreshHandler());

    await expect(httpClient.post('/auth/login?next=%2Fhome', {})).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });

    expect(refreshCalls).toBe(0);
    expect(unauthorized).not.toHaveBeenCalled();
  });

  test('skipAuthRefresh on one request skips the refresh for a normal endpoint', async () => {
    const calls: string[] = [];
    server.use(protectedHandler(calls), refreshHandler());

    await expect(httpClient.get('/secure', { skipAuthRefresh: true })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });

    expect(calls).toEqual(['Bearer old']);
    expect(refreshCalls).toBe(0);
    expect(unauthorized).not.toHaveBeenCalled();
  });

  test('a path that only starts like a skipped one still refreshes', async () => {
    const calls: string[] = [];
    server.use(
      http.get(`${ENV.API_BASE_URL}/auth/login-history`, ({ request }) => {
        const auth = request.headers.get('authorization') ?? '';
        calls.push(auth);
        return auth === 'Bearer new'
          ? HttpResponse.json({ ok: true })
          : HttpResponse.json({}, { status: 401 });
      }),
      refreshHandler(),
    );

    const response = await httpClient.get<{ ok: boolean }>('/auth/login-history');

    expect(response.data.ok).toBe(true);
    expect(calls).toEqual(['Bearer old', 'Bearer new']);
    expect(refreshCalls).toBe(1);
  });
});
