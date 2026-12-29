import axios, { type InternalAxiosRequestConfig } from 'axios';
import { z } from 'zod';

import { ENV, isProd } from '@config/env';
import { i18n } from '@services/i18n/i18n';
import { tokenStore } from '@services/secure-storage/tokenStore';
import { isPinningReady } from '@services/security/pinning/pinning'; // @tempo-feature:ssl-pinning
import { STORAGE_KEYS } from '@services/storage/keys';
import { storage } from '@services/storage/storage';

import { ApiError, normalizeError } from './errors';
import { createRequestId } from './requestId';
import { shouldSkipRefresh } from './skipRefresh';

let resolvedBaseUrl: string | undefined;

/**
 * Dev builds only: Mockrain's URL when the debug menu's API source is `backend`. The
 * `require` sits directly inside this exact `if`, so release bundles do not contain `apiSource`.
 */
function backendBaseUrl(): string | undefined {
  if (__DEV__ && !isProd) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- guarded require keeps the api source out of release bundles
    const { readApiSource, readBackendUrl } = require('./apiSource') as {
      readApiSource: () => string;
      readBackendUrl: () => string;
    };
    return readApiSource() === 'backend' ? readBackendUrl() : undefined;
  }
  return undefined;
}

/** Dev builds only: whether the requests go to a server that the developer has to start. */
function isLocalBackend(): boolean {
  if (__DEV__ && !isProd) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- guarded require keeps the api source out of release bundles
    const { isLocalAddress } = require('./apiSource') as {
      isLocalAddress: (url: string) => boolean;
    };
    return isLocalAddress(resolveBaseUrl());
  }
  return false;
}

/**
 * Debug-menu choice (non-prod only): the Mockrain URL when that API source is picked, otherwise the
 * base URL override, falling back to `ENV.API_BASE_URL`; read once per launch.
 */
export function resolveBaseUrl(): string {
  if (resolvedBaseUrl) {
    return resolvedBaseUrl;
  }
  if (!isProd) {
    try {
      const backend = backendBaseUrl();
      if (backend) {
        resolvedBaseUrl = backend;
        return backend;
      }
      const override = storage.getString(STORAGE_KEYS.apiBaseUrlOverride);
      if (override) {
        resolvedBaseUrl = override;
        return override;
      }
    } catch {
      // Storage not ready yet: use the env URL for now and look again on the next request.
      return ENV.API_BASE_URL;
    }
  }
  resolvedBaseUrl = ENV.API_BASE_URL;
  return resolvedBaseUrl;
}

/** Test helper: forget the cached base URL. */
export function resetBaseUrlCache(): void {
  resolvedBaseUrl = undefined;
}

/** The app's axios instance: auth, language and correlation headers are added per request. */
export const httpClient = axios.create({
  baseURL: ENV.API_BASE_URL,
  timeout: ENV.API_TIMEOUT_MS,
});
// @tempo-feature:ssl-pinning:start

/** Throws while pinning is enforced but not yet initialized; shared by every outgoing client. */
function assertPinningReady(): void {
  if (ENV.SSL_PINNING_ENABLED && !isPinningReady()) {
    // Closes the race where a request fires before pinning is enforced during bootstrap.
    throw new Error('CERT_PINNING_NOT_READY: request blocked until SSL pinning is initialized');
  }
}
// @tempo-feature:ssl-pinning:end

/** Adds base URL, Authorization, Accept-Language and x-request-id to an outgoing request. */
export function decorateRequest(config: InternalAxiosRequestConfig): InternalAxiosRequestConfig {
  // @tempo-feature:ssl-pinning:start
  assertPinningReady();
  // @tempo-feature:ssl-pinning:end
  const sessionVersion = tokenStore.getSessionVersion();
  if (config.sessionVersion !== undefined && config.sessionVersion !== sessionVersion) {
    throw new ApiError({ code: 'UNAUTHORIZED', message: 'Session changed' });
  }
  config.sessionVersion = sessionVersion;
  config.baseURL = resolveBaseUrl();
  const accessToken = tokenStore.getAccessToken();
  if (accessToken) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  }
  config.headers.set('Accept-Language', i18n.language);
  config.headers.set('x-request-id', createRequestId());
  return config;
}

httpClient.interceptors.request.use(decorateRequest);

declare module 'axios' {
  // Module augmentation requires `interface`; marks a request that was already replayed once.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- required by axios typing contract
  interface InternalAxiosRequestConfig {
    isRetry?: boolean;
    sessionVersion?: number;
  }
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- required by axios typing contract
  interface AxiosRequestConfig {
    /** Set on a request whose 401 must not trigger a token refresh or a sign-out. */
    skipAuthRefresh?: boolean;
  }
}

const REFRESH_PATH = '/auth/refresh';
const RefreshResponseSchema = z.object({ accessToken: z.string(), refreshToken: z.string() });

// A bare instance: sharing httpClient would re-enter these interceptors and could loop.
const refreshClient = axios.create({ timeout: ENV.API_TIMEOUT_MS });
// @tempo-feature:ssl-pinning:start

// Refresh must not leave the device before pinning is enforced, but it gets no Authorization header.
refreshClient.interceptors.request.use((config) => {
  assertPinningReady();
  return config;
});
// @tempo-feature:ssl-pinning:end

let unauthorizedHandler: (() => void) | undefined;

/** Registers what happens when the session cannot be recovered (bootstrap wires `signOut`). */
export function setUnauthorizedHandler(handler: (() => void) | undefined): void {
  unauthorizedHandler = handler;
}

type RefreshOutcome =
  // The store holds a working pair: from this refresh, or from a password change that finished meanwhile.
  | { kind: 'ok' }
  // The session is gone: the refresh token was rejected or the reply is unusable.
  | { kind: 'expired' }
  // Somebody signed out while the refresh was under way: its answer belongs to nobody.
  | { kind: 'signedOut' }
  // The session may still be valid: keep it and let the caller retry later.
  | { kind: 'transient'; error: unknown };

// Statuses that mean the server no longer accepts the refresh token.
const DEFINITIVE_REFRESH_STATUSES = new Set([400, 401, 403]);

function isDefinitiveRefreshFailure(error: unknown): boolean {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  return status !== undefined && DEFINITIVE_REFRESH_STATUSES.has(status);
}

type RefreshAnswer = { data: unknown } | { error: unknown };

async function requestRefresh(refreshToken: string): Promise<RefreshAnswer> {
  try {
    const response = await refreshClient.post<unknown>(
      REFRESH_PATH,
      { refreshToken },
      { baseURL: resolveBaseUrl() },
    );
    return { data: response.data };
  } catch (error) {
    return { error };
  }
}

async function performRefresh(): Promise<RefreshOutcome> {
  const refreshToken = tokenStore.getRefreshToken();
  if (!refreshToken) {
    return { kind: 'expired' };
  }
  const version = tokenStore.getSessionVersion();
  const answer = await requestRefresh(refreshToken);
  if (version !== tokenStore.getSessionVersion()) {
    return { kind: 'signedOut' };
  }
  const current = tokenStore.getRefreshToken();
  if (current !== refreshToken) {
    return { kind: current === null ? 'signedOut' : 'ok' };
  }
  if ('error' in answer) {
    // No response (offline, timeout) or a 5xx says nothing about the session itself.
    return isDefinitiveRefreshFailure(answer.error)
      ? { kind: 'expired' }
      : { kind: 'transient', error: answer.error };
  }
  const tokens = RefreshResponseSchema.safeParse(answer.data);
  if (!tokens.success) {
    return { kind: 'expired' };
  }
  await tokenStore.setTokens(tokens.data);
  return { kind: 'ok' };
}

let refreshInFlight: { version: number; promise: Promise<RefreshOutcome> } | undefined;

// Single-flight: concurrent 401s all await the same refresh and share its outcome.
function refreshAccessToken(): Promise<RefreshOutcome> {
  const version = tokenStore.getSessionVersion();
  if (refreshInFlight?.version !== version) {
    const promise = performRefresh().finally(() => {
      if (refreshInFlight?.version === version) {
        refreshInFlight = undefined;
      }
    });
    refreshInFlight = { version, promise };
  }
  return refreshInFlight.promise;
}

const BEARER_PREFIX = 'Bearer ';

// #region handle-unauthorized
async function handleUnauthorized(error: unknown): Promise<never> {
  if (!axios.isAxiosError(error) || error.response?.status !== 401 || !error.config) {
    throw error;
  }
  const config = error.config;
  if (shouldSkipRefresh(config)) {
    // A login-style 401 is an answer, not an expired session: normalize and reject it.
    throw error;
  }
  const sentHeader = config.headers.get('Authorization');
  if (typeof sentHeader !== 'string') {
    // The request was anonymous (e.g. wrong password on login): nothing to refresh.
    throw error;
  }
  if (config.sessionVersion !== tokenStore.getSessionVersion()) {
    throw error;
  }
  if (config.isRetry) {
    // The fresh token was rejected too: the session is gone.
    unauthorizedHandler?.();
    throw error;
  }

  const currentToken = tokenStore.getAccessToken();
  const sentToken = sentHeader.slice(BEARER_PREFIX.length);
  // Another request may already have refreshed while this one was in flight.
  if (currentToken === null || currentToken === sentToken) {
    const outcome = await refreshAccessToken();
    if (config.sessionVersion !== tokenStore.getSessionVersion()) {
      throw error;
    }
    if (outcome.kind === 'expired') {
      unauthorizedHandler?.();
      throw error;
    }
    if (outcome.kind === 'transient') {
      // Rejecting with the refresh error keeps the tokens; the final interceptor normalizes it.
      throw outcome.error;
    }
    if (outcome.kind === 'signedOut') {
      throw error;
    }
  }
  config.isRetry = true;
  return httpClient.request(config);
}
// #endregion handle-unauthorized

httpClient.interceptors.response.use((response) => response, handleUnauthorized);

// Registered last so refresh logic sees raw axios errors; callers only ever see ApiError.
httpClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    const apiError = normalizeError(error);
    if (apiError.code === 'NETWORK' && isLocalBackend()) {
      throw new ApiError({ code: 'NETWORK', message: apiError.message, isDevBackend: true });
    }
    throw apiError;
  },
);
