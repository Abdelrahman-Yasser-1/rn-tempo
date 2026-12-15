import { useState } from 'react';

import type { RunnerRequest } from '../api/admin-api.gen';

import {
  applyAuth,
  AUTH_KINDS,
  authProblem,
  DEFAULT_KEY_NAME,
  headerValue,
  readAuth,
  switchAuth,
  withoutAuth,
  wireLine,
  type AuthFields,
  type AuthKind,
  type AuthState,
  type KeyPlace,
} from './auth';
import { OauthSignIn, type OauthSignInProps } from './OauthSignIn';
import { Checkbox } from '../ui/controls';
import { Radio } from '../ui/controls';

export type AuthSectionProps = Readonly<{
  request: RunnerRequest;
  auth: AuthState;
  onChange: (request: RunnerRequest, auth: AuthState) => void;
  /** OAuth2 against this backend's own provider. Without it, OAuth2 only writes the header. */
  oauth?: OauthSignInProps;
}>;

function stateFor(kind: AuthKind, current: AuthState): AuthState {
  if (kind !== 'apikey') return { kind };
  return current.kind === 'apikey'
    ? current
    : { kind: 'apikey', name: DEFAULT_KEY_NAME, place: 'header' };
}

/** How the request signs in (R6). Each choice writes a header or a query parameter, which is what is saved and sent. */
export function AuthSection({ request, auth, onChange, oauth }: AuthSectionProps) {
  const [reveal, setReveal] = useState(false);
  const fields = readAuth(request, auth);
  // The key's value, kept while its name is being typed and can't hold it yet.
  const [keyDraft, setKeyDraft] = useState(fields.key);
  const key = fields.key === '' ? keyDraft : fields.key;
  const problem = authProblem(auth, fields);
  const line = wireLine(request, auth, reveal);
  const set = (change: Partial<AuthFields>) => {
    if (change.key !== undefined) setKeyDraft(change.key);
    onChange(applyAuth(request, auth, { ...fields, ...change }), auth);
  };
  const moveKey = (next: AuthState) => {
    onChange(applyAuth(withoutAuth(request, auth), next, { ...fields, key }), next);
  };
  const secret = reveal ? 'text' : 'password';
  const stray = auth.kind === 'none' && headerValue(request.headers, 'Authorization') !== undefined;

  return (
    <div className="runner-auth">
      <div className="runner-body-bar">
        <div className="runner-body-kinds" role="radiogroup" aria-label="Auth type">
          {AUTH_KINDS.map((item) => (
            <label key={item.id} className={auth.kind === item.id ? 'on' : undefined}>
              <Radio
                name="runner-auth-kind"
                checked={auth.kind === item.id}
                onChange={() => {
                  const next = stateFor(item.id, auth);
                  onChange(switchAuth(request, auth, next), next);
                }}
              />
              {item.label}
            </label>
          ))}
        </div>
        {auth.kind !== 'none' && (
          <label className="runner-inline">
            <Checkbox
              checked={reveal}
              onChange={(event) => {
                setReveal(event.target.checked);
              }}
            />
            Show secrets
          </label>
        )}
      </div>
      <div className="runner-graphql-split">
        <div className="runner-auth-fields">
          {auth.kind === 'none' && (
            <>
              <p className="runner-muted">This request is sent without signing in.</p>
              {stray && (
                <p className="runner-muted">
                  It still sends the Authorization header set under Headers.
                </p>
              )}
            </>
          )}
          {auth.kind === 'bearer' && (
            <label>
              Token
              <input
                type={secret}
                autoComplete="off"
                spellCheck={false}
                value={fields.token}
                placeholder="{{authToken}}"
                onChange={(event) => {
                  set({ token: event.target.value });
                }}
              />
            </label>
          )}
          {auth.kind === 'oauth2' && (
            <>
              <p className="runner-muted">
                Signs in with this backend&apos;s own OAuth provider and sends{' '}
                {'Authorization: Bearer {{token}}'}.
              </p>
              {oauth !== undefined && <OauthSignIn {...oauth} />}
            </>
          )}
          {auth.kind === 'appuser' && (
            <>
              <label>
                App user
                <input
                  autoComplete="off"
                  spellCheck={false}
                  value={fields.username}
                  placeholder="User name or email"
                  onChange={(event) => {
                    set({ username: event.target.value });
                  }}
                />
              </label>
              <p className="runner-muted">
                Each send gets a new access token for this user from this backend, as Log in as does
                under Users. It only goes to this backend&apos;s own address.
              </p>
            </>
          )}
          {auth.kind === 'basic' && (
            <>
              <label>
                Username
                <input
                  autoComplete="off"
                  spellCheck={false}
                  value={fields.username}
                  onChange={(event) => {
                    set({ username: event.target.value });
                  }}
                />
              </label>
              <label>
                Password
                <input
                  type={secret}
                  autoComplete="off"
                  value={fields.password}
                  onChange={(event) => {
                    set({ password: event.target.value });
                  }}
                />
              </label>
            </>
          )}
          {auth.kind === 'apikey' && (
            <>
              <label>
                Key name
                <input
                  spellCheck={false}
                  value={auth.name}
                  onChange={(event) => {
                    moveKey({ ...auth, name: event.target.value });
                  }}
                />
              </label>
              <label>
                Value
                <input
                  type={secret}
                  autoComplete="off"
                  spellCheck={false}
                  value={key}
                  onChange={(event) => {
                    set({ key: event.target.value });
                  }}
                />
              </label>
              <label>
                Add to
                <select
                  value={auth.place}
                  onChange={(event) => {
                    moveKey({ ...auth, place: event.target.value as KeyPlace });
                  }}
                >
                  <option value="header">Header</option>
                  <option value="query">Query parameters</option>
                </select>
              </label>
            </>
          )}
          {problem !== null && (
            <p className="runner-problem" role="alert">
              {problem}
            </p>
          )}
        </div>
        <aside className="runner-aside" aria-label="On the wire">
          <h3 className="runner-section">What goes on the wire</h3>
          <pre className="runner-encoded">{line ?? 'Nothing is added.'}</pre>
          <p className="runner-muted">
            {auth.kind === 'apikey' && auth.place === 'query'
              ? 'The key is a query parameter, so it also shows under Params and in the URL.'
              : auth.kind === 'none'
                ? 'Pick a way to sign in to add a header.'
                : 'The header also shows under Headers. Use a {{variable}} to keep the secret in an environment instead of the saved file.'}
          </p>
        </aside>
      </div>
    </div>
  );
}
