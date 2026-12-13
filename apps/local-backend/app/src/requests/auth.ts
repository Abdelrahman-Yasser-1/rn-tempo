import type { RunnerHeader, RunnerRequest } from '../api/admin-api.gen';

import { APP_USER_PREFIX, paramsOf, pieces, withParams, type Row } from './model';

/**
 * The ways a request can sign in (R6). The engine has no auth of its own, so each one is written into the request as
 * a header or a query parameter, and that is what is saved and sent.
 */
export const AUTH_KINDS = [
  { id: 'none', label: 'No auth' },
  { id: 'bearer', label: 'Bearer' },
  { id: 'basic', label: 'Basic' },
  { id: 'apikey', label: 'API key' },
  { id: 'appuser', label: 'Act as app user' },
  { id: 'oauth2', label: 'OAuth2' },
] as const;
export type AuthKind = (typeof AUTH_KINDS)[number]['id'];

export type KeyPlace = 'header' | 'query';
export type AuthState = Readonly<
  | { kind: 'none' | 'bearer' | 'basic' | 'appuser' | 'oauth2' }
  | { kind: 'apikey'; name: string; place: KeyPlace }
>;
export type AuthFields = Readonly<{
  token: string;
  username: string;
  password: string;
  key: string;
}>;

export const NO_AUTH: AuthState = { kind: 'none' };
export const DEFAULT_KEY_NAME = 'X-API-Key';
const AUTHORIZATION = 'Authorization';

/** A header name as the engine takes it. */
export const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export function headerValue(headers: readonly RunnerHeader[], name: string): string | undefined {
  return headers.find((header) => sameName(header.name, name))?.value;
}

/** The headers with the first one of this name set to `value` (in place), or every one of this name taken out for `null`. */
export function withHeader(
  headers: readonly RunnerHeader[],
  name: string,
  value: string | null,
): RunnerHeader[] {
  if (value === null) return headers.filter((header) => !sameName(header.name, name));
  const at = headers.findIndex((header) => sameName(header.name, name));
  if (at < 0) return [...headers, { name, value }];
  return headers.map((header, index) => (index === at ? { name: header.name, value } : header));
}

function toBase64(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text: string): string | undefined {
  try {
    const bytes = Uint8Array.from(atob(text.trim()), (char) => char.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

const BEARER = /^bearer\s+/i;
/** `Bearer {{$appUser:mona}}`: the header Act as app user writes. */
const APP_USER = /^bearer\s+\{\{\s*\$appUser:([^{}\s]{1,64})\s*\}\}$/i;
/** What OAuth2 writes: the token its sign-in keeps as `Local`'s `{{token}}`. */
export const OAUTH2_HEADER = 'Bearer {{token}}';
/** An app user to act as: a user name or email, with no spaces or braces. */
export const APP_USER_NAME = /^[^{}\s]{1,64}$/;
const BASIC = /^basic\s+/i;

/** What a request's Authorization header says, when no choice was made in this tab (a saved request, a pasted cURL). */
export function inferAuth(request: RunnerRequest): AuthState {
  const value = headerValue(request.headers, AUTHORIZATION)?.trim() ?? '';
  if (APP_USER.test(value)) return { kind: 'appuser' };
  if (BEARER.test(value)) return { kind: 'bearer' };
  if (BASIC.test(value) && fromBase64(value.replace(BASIC, ''))?.includes(':') === true)
    return { kind: 'basic' };
  return NO_AUTH;
}

function queryValue(url: string, name: string): string | undefined {
  const row = paramsOf(url).find((item) => item.key === name);
  if (row === undefined) return undefined;
  try {
    return decodeURIComponent(row.value.replace(/\+/g, ' '));
  } catch {
    return row.value;
  }
}

/** The values the Authorization part shows, read back from the request. */
export function readAuth(request: RunnerRequest, state: AuthState): AuthFields {
  const empty: AuthFields = { token: '', username: '', password: '', key: '' };
  const header = headerValue(request.headers, AUTHORIZATION)?.trimStart() ?? '';
  if (state.kind === 'bearer')
    return { ...empty, token: BEARER.test(header) ? header.replace(BEARER, '') : '' };
  if (state.kind === 'appuser')
    return { ...empty, username: APP_USER.exec(header.trim())?.[1] ?? '' };
  if (state.kind === 'basic') {
    const decoded = BASIC.test(header) ? fromBase64(header.replace(BASIC, '')) : undefined;
    if (decoded === undefined) return empty;
    const colon = decoded.indexOf(':');
    return colon < 0
      ? { ...empty, username: decoded }
      : { ...empty, username: decoded.slice(0, colon), password: decoded.slice(colon + 1) };
  }
  if (state.kind === 'apikey') {
    const value =
      state.place === 'header'
        ? HEADER_NAME.test(state.name)
          ? headerValue(request.headers, state.name)
          : undefined
        : queryValue(request.url, state.name);
    return { ...empty, key: value ?? '' };
  }
  return empty;
}

function encodeQuery(text: string): string {
  return pieces(text)
    .map((piece) => (piece.variable === undefined ? encodeURIComponent(piece.text) : piece.text))
    .join('');
}

function withQuery(url: string, name: string, value: string | null): string {
  const rows: Row[] = paramsOf(url);
  const at = rows.findIndex((row) => row.key === name);
  if (value === null)
    return at < 0
      ? url
      : withParams(
          url,
          rows.filter((row) => row.key !== name),
        );
  const encoded = encodeQuery(value);
  if (at >= 0)
    return withParams(
      url,
      rows.map((row, index) => (index === at ? { ...row, value: encoded } : row)),
    );
  return withParams(url, [
    ...rows,
    { id: 'key', enabled: true, key: name, value: encoded, description: '' },
  ]);
}

/** The request without the credential this choice writes (its header or query parameter). */
export function withoutAuth(request: RunnerRequest, state: AuthState): RunnerRequest {
  if (
    state.kind === 'bearer' ||
    state.kind === 'basic' ||
    state.kind === 'appuser' ||
    state.kind === 'oauth2'
  )
    return { ...request, headers: withHeader(request.headers, AUTHORIZATION, null) };
  if (state.kind === 'apikey' && state.name.trim() !== '') {
    return state.place === 'header'
      ? { ...request, headers: withHeader(request.headers, state.name, null) }
      : { ...request, url: withQuery(request.url, state.name, null) };
  }
  return request;
}

/**
 * The request with this choice's credential written in. Empty values write nothing, so a half-filled form never
 * sends a bare `Bearer`.
 */
export function applyAuth(
  request: RunnerRequest,
  state: AuthState,
  fields: AuthFields,
): RunnerRequest {
  if (state.kind === 'bearer') {
    const token = fields.token;
    return {
      ...request,
      headers: withHeader(
        request.headers,
        AUTHORIZATION,
        token.trim() === '' ? null : `Bearer ${token}`,
      ),
    };
  }
  if (state.kind === 'oauth2')
    return { ...request, headers: withHeader(request.headers, AUTHORIZATION, OAUTH2_HEADER) };
  if (state.kind === 'appuser') {
    const user = fields.username.trim();
    return {
      ...request,
      headers: withHeader(
        request.headers,
        AUTHORIZATION,
        APP_USER_NAME.test(user) ? `Bearer {{${APP_USER_PREFIX}${user}}}` : null,
      ),
    };
  }
  if (state.kind === 'basic') {
    const value =
      fields.username === '' && fields.password === ''
        ? null
        : `Basic ${toBase64(`${fields.username}:${fields.password}`)}`;
    return { ...request, headers: withHeader(request.headers, AUTHORIZATION, value) };
  }
  if (state.kind === 'apikey') {
    const name = state.name.trim();
    if (name === '') return request;
    const value = fields.key === '' ? null : fields.key;
    if (state.place === 'header') {
      if (!HEADER_NAME.test(name)) return request;
      return { ...request, headers: withHeader(request.headers, name, value) };
    }
    return { ...request, url: withQuery(request.url, name, value) };
  }
  return request;
}

/** A change from one choice to another (or to another key name or place). The old credential goes; the value carries when it can. */
export function switchAuth(request: RunnerRequest, from: AuthState, to: AuthState): RunnerRequest {
  const old = readAuth(request, from);
  const cleared = withoutAuth(request, from);
  const carried: AuthFields =
    from.kind === to.kind
      ? old
      : {
          token: old.token || old.key,
          username: old.username,
          password: old.password,
          key: old.key || old.token,
        };
  return applyAuth(cleared, to, carried);
}

/** What the Authorization part warns about, if anything. */
export function authProblem(state: AuthState, fields: AuthFields): string | null {
  if (
    state.kind === 'basic' &&
    pieces(`${fields.username}${fields.password}`).some((piece) => piece.variable !== undefined)
  )
    return 'Basic sign-in is encoded before the engine fills in variables, so {{names}} here are sent as typed. Use plain values, or a Bearer token with a variable.';
  if (state.kind === 'appuser') {
    if (fields.username.trim() === '')
      return 'Write the user name or email of the app user to act as.';
    if (!APP_USER_NAME.test(fields.username.trim()))
      return 'An app user is a user name or email, with no spaces or braces.';
  }
  if (state.kind === 'apikey') {
    if (state.name.trim() === '') return 'Give the key a name.';
    if (state.place === 'header' && !HEADER_NAME.test(state.name.trim()))
      return 'A header name is letters, digits and - (no spaces or colons).';
  }
  return null;
}

/** The line this choice adds to the request, with the secret hidden unless `reveal`. Null when nothing is sent. */
export function wireLine(request: RunnerRequest, state: AuthState, reveal: boolean): string | null {
  const mask = (value: string): string =>
    reveal ? value : value.length <= 4 ? '••••' : `${value.slice(0, 4)}••••`;
  const fields = readAuth(request, state);
  if (state.kind === 'bearer')
    return fields.token === '' ? null : `Authorization: Bearer ${mask(fields.token)}`;
  if (state.kind === 'oauth2') return `Authorization: ${OAUTH2_HEADER}`;
  if (state.kind === 'appuser')
    return fields.username === ''
      ? null
      : `Authorization: Bearer (a new token for ${fields.username}, each send)`;
  if (state.kind === 'basic') {
    const value = headerValue(request.headers, AUTHORIZATION)?.replace(BASIC, '').trim() ?? '';
    return value === '' ? null : `Authorization: Basic ${mask(value)}`;
  }
  if (state.kind === 'apikey') {
    if (fields.key === '' || state.name.trim() === '') return null;
    return state.place === 'header'
      ? `${state.name.trim()}: ${mask(fields.key)}`
      : `?${state.name.trim()}=${mask(fields.key)}`;
  }
  return null;
}

export const authLabel = (state: AuthState): string =>
  state.kind === 'none' ? '' : (AUTH_KINDS.find((kind) => kind.id === state.kind)?.label ?? '');
