import { useState } from 'react';

import type { RunnerOauthToken } from '../api/admin-api.gen';
import { errorMessage } from '../lib/errors';
import { Skeleton } from '../ui/Skeleton';

export type OauthSignInProps = Readonly<{
  /** The backend's OAuth clients, or undefined while they load. Empty when OAuth is off. */
  clients: readonly { clientId: string; name?: string }[] | undefined;
  canWrite: boolean;
  signIn: (input: { client: string; user: string; scope: string }) => Promise<RunnerOauthToken>;
}>;

const DEFAULT_SCOPE = 'openid profile email';

/**
 * OAuth2 against this backend's own provider (T17.E2): signs in as an app user through one of its clients, as its
 * sign-in page would, and keeps the tokens as `Local`'s `{{token}}` and `{{refreshToken}}`.
 */
export function OauthSignIn({ clients, canWrite, signIn }: OauthSignInProps) {
  const [client, setClient] = useState('');
  const [user, setUser] = useState('');
  const [scope, setScope] = useState(DEFAULT_SCOPE);
  const [state, setState] = useState<{
    busy?: boolean;
    error?: string;
    done?: RunnerOauthToken & { user: string };
  }>({});
  if (clients === undefined) return <Skeleton label="Reading the OAuth clients" />;
  if (clients.length === 0)
    return (
      <p className="runner-muted">
        This backend has no OAuth clients yet. Turn OAuth on and add a client under Settings, OAuth.
      </p>
    );
  const chosen = clients.some((item) => item.clientId === client)
    ? client
    : (clients[0]?.clientId ?? '');
  const submit = async () => {
    setState({ busy: true });
    try {
      const done = await signIn({ client: chosen, user: user.trim(), scope });
      setState({ done: { ...done, user: user.trim() } });
    } catch (caught) {
      setState({ error: errorMessage(caught) });
    }
  };
  const done = state.done;
  return (
    <>
      <label>
        Client
        <select
          value={chosen}
          onChange={(event) => {
            setClient(event.target.value);
          }}
        >
          {clients.map((item) => (
            <option key={item.clientId} value={item.clientId}>
              {item.name === undefined || item.name === ''
                ? item.clientId
                : `${item.name} (${item.clientId})`}
            </option>
          ))}
        </select>
      </label>
      <label>
        Sign in as
        <input
          autoComplete="off"
          spellCheck={false}
          value={user}
          placeholder="User name or email"
          onChange={(event) => {
            setUser(event.target.value);
          }}
        />
      </label>
      <label>
        Scope
        <input
          spellCheck={false}
          value={scope}
          onChange={(event) => {
            setScope(event.target.value);
          }}
        />
      </label>
      <div className="runner-run-actions">
        <button
          type="button"
          className="primary"
          disabled={!canWrite || user.trim() === '' || state.busy === true}
          onClick={() => {
            void submit();
          }}
        >
          {state.busy === true ? 'Signing in…' : 'Get new token'}
        </button>
      </div>
      {!canWrite && <p className="runner-muted">Getting a token needs the editor role.</p>}
      <p className="runner-muted">
        The token is kept as {'{{token}}'} in Local, never in the request&apos;s file, so send with
        the Local environment.
      </p>
      {state.error !== undefined && (
        <p role="alert" className="runner-error">
          No token: {state.error}
        </p>
      )}
      {done !== undefined && (
        <div role="status">
          <p>
            {done.saved === 'saved'
              ? `Signed in as ${done.user}. The token works for ${String(Math.round(done.expiresIn / 60))} minutes.`
              : 'Signed in, but the token could not be kept in Local.'}
          </p>
          {done.idTokenClaims !== undefined && (
            <details>
              <summary>ID token</summary>
              <pre className="runner-code">{JSON.stringify(done.idTokenClaims, null, 2)}</pre>
            </details>
          )}
        </div>
      )}
    </>
  );
}
