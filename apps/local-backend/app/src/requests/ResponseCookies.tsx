import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { RunnerCookie, RunnerCookieList, RunnerHeader } from '../api/admin-api.gen';
import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import { keys, useAdminQuery } from '../hooks/lb';

/** A cookie as a response's Set-Cookie header writes it: the name and value, then what the attributes say. */
export type SetCookie = Readonly<{ name: string; value: string; details: string[] }>;

/** The cookies a response sets, from its Set-Cookie headers, in order. A header with no name is left out. */
export function setCookiesOf(headers: readonly RunnerHeader[]): SetCookie[] {
  const out: SetCookie[] = [];
  for (const header of headers) {
    if (header.name.toLowerCase() !== 'set-cookie') continue;
    const [pair = '', ...attributes] = header.value.split(';');
    const at = pair.indexOf('=');
    const name = (at < 0 ? '' : pair.slice(0, at)).trim();
    if (name === '') continue;
    out.push({
      name,
      value: pair.slice(at + 1).trim(),
      details: attributes.map((attribute) => attribute.trim()).filter((text) => text !== ''),
    });
  }
  return out;
}

/** When a jar cookie ends, in words. */
export function cookieEnds(cookie: RunnerCookie): string {
  if (cookie.expires === undefined) return 'When the jar is cleared';
  const at = new Date(cookie.expires);
  return Number.isNaN(at.getTime()) ? cookie.expires : at.toLocaleString();
}

/** The attributes of a jar cookie that matter when reading it: where it goes and how it is guarded. */
function flags(cookie: RunnerCookie): string {
  return [
    cookie.hostOnly ? `only ${cookie.domain}` : `${cookie.domain} and its subdomains`,
    cookie.secure ? 'HTTPS only' : undefined,
    cookie.httpOnly ? 'HttpOnly' : undefined,
    cookie.sameSite === undefined ? undefined : `SameSite ${cookie.sameSite}`,
  ]
    .filter((item) => item !== undefined)
    .join(' · ');
}

export type CookieJarAccess = Readonly<{ backend: string; canEdit: boolean }>;

/** The jar (T17.E2): every cookie the runner keeps for this backend, with Remove and Clear jar for editors. */
function CookieJarList({ backend, canEdit }: CookieJarAccess) {
  const api = useApi();
  const queries = useQueryClient();
  const jar = useAdminQuery<RunnerCookieList>(backend, '/runner/cookies');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const remove = async (filter: Partial<Pick<RunnerCookie, 'domain' | 'path' | 'name'>>) => {
    setBusy(true);
    setProblem(null);
    try {
      const query = new URLSearchParams(filter).toString();
      await adminSend(api, backend, 'DELETE', `/runner/cookies${query === '' ? '' : `?${query}`}`);
      await queries.invalidateQueries({ queryKey: keys.admin(backend, '/runner/cookies') });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  if (jar.error !== null)
    return (
      <p role="alert" className="runner-error">
        The cookie jar could not be read: {jar.error.message}
      </p>
    );
  const cookies = jar.data?.cookies;
  if (cookies === undefined) return <p className="runner-muted">Reading the cookie jar…</p>;
  return (
    <>
      <div className="runner-cookie-head">
        <h3 className="runner-section">In the jar</h3>
        <span className="runner-muted">
          {cookies.length === 0
            ? 'Empty'
            : `${String(cookies.length)} ${cookies.length === 1 ? 'cookie' : 'cookies'}, sent back to the addresses they match`}
        </span>
        {canEdit && cookies.length > 0 && (
          <button
            type="button"
            className="runner-head-action"
            disabled={busy}
            onClick={() => {
              void remove({});
            }}
          >
            Clear jar
          </button>
        )}
      </div>
      {problem !== null && (
        <p role="alert" className="runner-error">
          The cookie was not removed: {problem}
        </p>
      )}
      {cookies.length > 0 && (
        <table className="runner-headers runner-cookies" aria-label="Cookie jar">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Value</th>
              <th scope="col">Goes to</th>
              <th scope="col">Ends</th>
              {canEdit && <th scope="col">Remove</th>}
            </tr>
          </thead>
          <tbody>
            {cookies.map((cookie) => (
              <tr key={`${cookie.domain} ${cookie.path} ${cookie.name}`}>
                <td>{cookie.name}</td>
                <td className="runner-cookie-value">{cookie.value}</td>
                <td>
                  <span className="runner-code">{`${cookie.domain}${cookie.path}`}</span>
                  <span className="runner-muted"> {flags(cookie)}</span>
                </td>
                <td>{cookieEnds(cookie)}</td>
                {canEdit && (
                  <td>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Remove ${cookie.name} for ${cookie.domain}${cookie.path}`}
                      onClick={() => {
                        void remove({
                          domain: cookie.domain,
                          path: cookie.path,
                          name: cookie.name,
                        });
                      }}
                    >
                      Remove
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

export type ResponseCookiesProps = Readonly<{
  headers: readonly RunnerHeader[];
  /** The backend's jar, on a local engine; left out on a team server, which keeps none. */
  jar?: CookieJarAccess | undefined;
}>;

/** The response's Cookies view (R8): what this response set, then the jar the runner keeps. */
export function ResponseCookies({ headers, jar }: ResponseCookiesProps) {
  const set = setCookiesOf(headers);
  return (
    <div className="runner-cookie-view">
      <h3 className="runner-section">Set by this response</h3>
      {set.length === 0 ? (
        <p className="runner-muted">This response sets no cookies.</p>
      ) : (
        <table className="runner-headers runner-cookies" aria-label="Cookies set by this response">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Value</th>
              <th scope="col">Attributes</th>
            </tr>
          </thead>
          <tbody>
            {set.map((cookie, index) => (
              <tr key={index}>
                <td>{cookie.name}</td>
                <td className="runner-cookie-value">{cookie.value}</td>
                <td>{cookie.details.join('; ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {jar === undefined ? (
        <p className="runner-muted">A team server keeps no cookie jar; each send stands alone.</p>
      ) : (
        <CookieJarList backend={jar.backend} canEdit={jar.canEdit} />
      )}
    </div>
  );
}
