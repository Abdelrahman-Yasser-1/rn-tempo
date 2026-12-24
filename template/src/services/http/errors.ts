import axios from 'axios';
import { z } from 'zod';

export type ApiErrorCode =
  | 'NETWORK'
  | 'TIMEOUT'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION'
  | 'SERVER'
  | 'UNKNOWN';

export type ApiErrorInit = {
  code: ApiErrorCode;
  message: string;
  status?: number;
  details?: unknown;
  /** Overrides the default, see `ApiError.isOperational`. */
  isOperational?: boolean;
  /** Dev builds only: the request went to Mockrain picked in the debug menu. */
  isDevBackend?: boolean;
};

/** Network, timeout, 4xx and 5xx are expected at runtime; an unexpected shape or error is a bug. */
function isOperationalByDefault(code: ApiErrorCode, status: number | undefined): boolean {
  return code !== 'UNKNOWN' || (status !== undefined && status < 500);
}

/** The only error type the data layer throws; UI maps `code` to a translated message. */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status?: number;
  readonly details?: unknown;
  /**
   * True for expected runtime failures (offline, timeout, 4xx, 5xx): log at `warn`. False for
   * programmer or contract bugs (a response that does not match its schema): log at `error`.
   */
  readonly isOperational: boolean;
  /** Dev builds only: the request went to Mockrain picked in the debug menu. */
  readonly isDevBackend: boolean;

  /** Builds an error from a code and message, plus optional HTTP status and raw details. */
  constructor({
    code,
    message,
    status,
    details,
    isOperational,
    isDevBackend,
  }: Readonly<ApiErrorInit>) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
    this.isOperational = isOperational ?? isOperationalByDefault(code, status);
    this.isDevBackend = isDevBackend ?? false;
  }
}

const TIMEOUT_CODES = new Set(['ECONNABORTED', 'ETIMEDOUT']);

function codeForStatus(status: number): ApiErrorCode {
  if (status === 401) {
    return 'UNAUTHORIZED';
  }
  if (status === 403) {
    return 'FORBIDDEN';
  }
  if (status === 404) {
    return 'NOT_FOUND';
  }
  if (status === 400 || status === 409 || status === 422) {
    return 'VALIDATION';
  }
  return status >= 500 ? 'SERVER' : 'UNKNOWN';
}

function serverMessage(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null) {
    return undefined;
  }
  const message: unknown = Reflect.get(data, 'message');
  return typeof message === 'string' ? message : undefined;
}

/** Converts anything thrown by the HTTP layer into an `ApiError`. */
export function normalizeError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (axios.isAxiosError(error)) {
    if (error.response) {
      const { status } = error.response;
      const data: unknown = error.response.data;
      return new ApiError({
        code: codeForStatus(status),
        status,
        message: serverMessage(data) ?? error.message,
        details: data,
      });
    }
    // No response: a timeout, or offline / DNS / TLS failure / dropped connection.
    const isTimeout = error.code !== undefined && TIMEOUT_CODES.has(error.code);
    return new ApiError({ code: isTimeout ? 'TIMEOUT' : 'NETWORK', message: error.message });
  }
  return new ApiError({
    code: 'UNKNOWN',
    message: error instanceof Error ? error.message : 'Unknown error',
  });
}

const RefusedFieldsSchema = z.object({ errors: z.array(z.object({ path: z.string() })) });

/**
 * Whether the backend refused this field of the body. The path is the field itself (`password`), or
 * `body.password` in the answers of the local backend.
 */
export function isFieldRefused(error: unknown, field: string): boolean {
  const { code, details } = normalizeError(error);
  const refused = code === 'VALIDATION' ? RefusedFieldsSchema.safeParse(details).data : undefined;
  return refused?.errors.some(({ path }) => path === field || path === `body.${field}`) ?? false;
}

export type ErrorMessageKey =
  | 'network'
  | 'networkDevBackend'
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'validation'
  | 'server'
  | 'unknown';

const MESSAGE_KEYS: Record<ApiErrorCode, ErrorMessageKey> = {
  NETWORK: 'network',
  TIMEOUT: 'timeout',
  UNAUTHORIZED: 'unauthorized',
  FORBIDDEN: 'forbidden',
  NOT_FOUND: 'notFound',
  VALIDATION: 'validation',
  SERVER: 'server',
  UNKNOWN: 'unknown',
};

/** Key inside the `errors` namespace: `t(getErrorMessageKey(error), { ns: 'errors' })`. */
export function getErrorMessageKey(error: unknown): ErrorMessageKey {
  const normalized = normalizeError(error);
  // A dev build talking to the local backend (Mockrain): say what usually breaks (not running, wrong URL, untrusted
  // certificate) instead of "no internet".
  return normalized.code === 'NETWORK' && normalized.isDevBackend
    ? 'networkDevBackend'
    : MESSAGE_KEYS[normalized.code];
}

/** Whether retrying the same request can plausibly succeed (transient failures only). */
export function isRetryable(error: unknown): boolean {
  const { code } = normalizeError(error);
  return code === 'NETWORK' || code === 'TIMEOUT' || code === 'SERVER';
}

// Keys of the `errors` namespace, declared here so the i18n extractor keeps them.
// t('network', { ns: 'errors', defaultValue: 'No internet connection. Check your network and try again.' })
// t('networkDevBackend', { ns: 'errors', defaultValue: "Can't reach Mockrain. Check that it is running, the URL in the debug menu, and that this device trusts its certificate." })
// t('timeout', { ns: 'errors', defaultValue: 'The request took too long. Please try again.' })
// t('unauthorized', { ns: 'errors', defaultValue: 'Your session has expired. Please sign in again.' })
// t('forbidden', { ns: 'errors', defaultValue: "You don't have permission to do this." })
// t('notFound', { ns: 'errors', defaultValue: "We couldn't find what you were looking for." })
// t('validation', { ns: 'errors', defaultValue: 'Some of the information you entered is invalid.' })
// t('server', { ns: 'errors', defaultValue: 'Something went wrong on our side. Please try again later.' })
// t('unknown', { ns: 'errors', defaultValue: 'Something went wrong. Please try again.' })
