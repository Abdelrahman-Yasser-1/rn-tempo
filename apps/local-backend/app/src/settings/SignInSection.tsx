import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { ConfirmDialog } from '../components';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { errorMessage } from '../lib/errors';
import { appAuthSnippet } from '../lib/integrations';
import { CopyButton } from '../ui/CopyButton';
import { ErrorNote } from '../ui/bits';

import type { Problems, SettingsForm } from './draft';
import { LOOK_LABELS, OAUTH_LOOKS, redirectOk, type OauthClientForm, type OauthForm, type OauthLook } from './oauth';
import { SignInRows } from './OtherSections';
import { SettingRow, Switch } from './parts';
import { Skeleton } from '../ui/Skeleton';

type Update = (change: (form: SettingsForm) => SettingsForm) => void;

/** What `GET /oauth` reads: the saved mock, whether each client has a secret (never the secret), and its addresses. */
export interface OauthView {
  enabled: boolean;
  provider: string;
  clients: { clientId: string; name?: string; redirectUris: string[]; secretConfigured: boolean }[];
  endpoints: { issuer: string; authorizationEndpoint: string; tokenEndpoint: string; userinfoEndpoint: string; jwksUri: string; discovery: string };
}

const ADDRESSES = [
  ['Issuer', 'issuer'],
  ['Authorization endpoint', 'authorizationEndpoint'],
  ['Token endpoint', 'tokenEndpoint'],
  ['Userinfo endpoint', 'userinfoEndpoint'],
  ['JWKS', 'jwksUri'],
  ['Discovery', 'discovery'],
] as const;

/**
 * Sign-in and OAuth (S4): the OAuth sign-in mock (on or off, which provider it looks like, and its clients with their
 * redirect URIs), the addresses to paste into an app, the token lifetimes and upload limit, and who can issue tokens.
 * Every setting goes to the page's draft and the save bar writes it with the rest. A client secret is not a setting:
 * it lives in `.data/secrets.json`, is made or removed at once, and is shown only once.
 */
export function SignInSection({ backend, team, form, problems, update }: { backend: BackendStatus; team: boolean; form: SettingsForm; problems: Problems; update: Update }) {
  const view = useAdminQuery<OauthView>(backend.path, '/oauth');
  const oauth = form.oauth;
  const set = (change: (value: OauthForm) => OauthForm) => {
    update((f) => ({ ...f, oauth: { ...change(f.oauth) } }));
  };
  const issuer = view.data?.endpoints.issuer;

  return (
    <>
      <SettingRow
        label="OAuth mock"
        htmlFor="settings-oauth"
        help={`${issuer === undefined || issuer === '' ? '' : `Issuer ${issuer}. `}Serves authorize, token and userinfo, so your app's real sign-in flow runs against this backend's app users.`}
      >
        <Switch id="settings-oauth" checked={oauth.enabled} onChange={(enabled) => { set((o) => ({ ...o, enabled })); }} />
      </SettingRow>
      <SettingRow label="Look like" htmlFor="settings-oauth-look" help="A local imitation: it picks the claim names of the ID token and userinfo. No real account is used and nothing calls Google, Apple or GitHub.">
        <select id="settings-oauth-look" value={oauth.look} aria-describedby="settings-oauth-look-help" onChange={(event) => { set((o) => ({ ...o, look: event.target.value as OauthLook })); }}>
          {OAUTH_LOOKS.map((look) => (
            <option key={look} value={look}>
              {LOOK_LABELS[look]}
              {look === 'generic' ? '' : ' · local'}
            </option>
          ))}
        </select>
      </SettingRow>
      <ClientsRow backend={backend} oauth={oauth} view={view.data} problem={problems.oauthClients} set={set} />
      <SettingRow label="Addresses to paste" help="Your app's OAuth or OpenID Connect library needs these. They change with the port and HTTPS.">
        {view.isError ? <ErrorNote error={view.error} /> : view.data === undefined ? <Skeleton label="Reading the addresses" /> : <Addresses view={view.data} />}
      </SettingRow>
      <SignInRows form={form} problems={problems} update={update} />
      <SettingRow label="Who can issue tokens" help="The engine sets this rule; it can't be changed here.">
        <p className="settings-note">
          {team
            ? 'App users get tokens by signing in, or through the OAuth mock. Editors and admins on this team server can also issue a token for an app user; viewers can’t.'
            : 'App users get tokens by signing in, or through the OAuth mock. Anyone who opens this backend in the app can also issue a token for an app user.'}{' '}
          A token works for the access token lifetime below.
        </p>
      </SettingRow>
    </>
  );
}

/** The mock's addresses, each with Copy, and a react-native-app-auth config for the first saved client. */
function Addresses({ view }: { view: OauthView }) {
  const first = view.clients[0];
  return (
    <>
      <dl className="settings-addresses" aria-label="OAuth addresses">
        {ADDRESSES.map(([label, key]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>
              <code>{view.endpoints[key]}</code>
              <CopyButton text={view.endpoints[key]} label={`Copy ${label}`} />
            </dd>
          </div>
        ))}
      </dl>
      {first === undefined ? null : (
        <div className="settings-snippet">
          <div className="settings-inline">
            <span className="settings-unit">react-native-app-auth · {first.clientId}</span>
            <CopyButton text={appAuthSnippet(view.endpoints, first.clientId, first.redirectUris[0] ?? '')} label="Copy config" />
          </div>
          <pre aria-label="react-native-app-auth config">{appAuthSnippet(view.endpoints, first.clientId, first.redirectUris[0] ?? '')}</pre>
        </div>
      )}
    </>
  );
}

type SecretAction = { kind: 'make' | 'remove'; clientId: string };

/** The clients, each with its id, redirect URIs and secret, and Add client. */
function ClientsRow({ backend, oauth, view, problem, set }: { backend: BackendStatus; oauth: OauthForm; view: OauthView | undefined; problem: string | undefined; set: (change: (value: OauthForm) => OauthForm) => void }) {
  const api = useApi();
  const refresh = useRefresh(backend.path);
  const [shown, setShown] = useState<{ clientId: string; value: string } | null>(null);
  const [confirm, setConfirm] = useState<SecretAction | null>(null);
  const secret = useMutation({
    mutationFn: async (action: SecretAction) => {
      const path = `/oauth/clients/${encodeURIComponent(action.clientId)}/secret`;
      if (action.kind === 'remove') {
        await adminSend(api, backend.path, 'DELETE', path);
        setShown((current) => (current?.clientId === action.clientId ? null : current));
        return;
      }
      const made = await adminSend<{ secret: string }>(api, backend.path, 'POST', path);
      setShown({ clientId: action.clientId, value: made.secret });
    },
    onSettled: refresh,
  });
  const setClient = (index: number, change: (client: OauthClientForm) => OauthClientForm) => {
    set((o) => ({ ...o, clients: o.clients.map((client, at) => (at === index ? change(client) : client)) }));
  };
  const hasSecret = (clientId: string) => view?.clients.find((client) => client.clientId === clientId)?.secretConfigured === true;

  return (
    <SettingRow label="Clients" help="The apps that may sign in. A code goes only to a redirect URI listed here, matched exactly. PKCE with S256 is always required.">
      {shown === null ? null : (
        <div className="settings-callout" data-tone="warn" role="status" aria-label="New client secret">
          <strong>Client secret of {shown.clientId}</strong>
          <p>Copy it now. It is not shown again; make a new one if it is lost.</p>
          <code className="settings-secret">{shown.value}</code>
          <CopyButton text={shown.value} label="Copy client secret" />
          <button type="button" onClick={() => { setShown(null); }}>
            Done
          </button>
        </div>
      )}
      {oauth.clients.length === 0 ? <p className="settings-note">No clients yet. Add the app that signs in.</p> : null}
      {oauth.clients.map((client, index) => {
        const number = String(index + 1);
        const name = client.clientId.trim() === '' ? `client ${number}` : client.clientId.trim();
        // A secret belongs to a saved client id; a new or renamed client gets one after Save.
        const savedId = client.saved !== null && client.saved === client.clientId.trim() && view?.clients.some((item) => item.clientId === client.saved) === true ? client.saved : null;
        return (
          // Clients can be renamed while typed and have no other id, so the position is the key; the inputs are controlled.
          <div key={index} className="settings-client" role="group" aria-label={`Client ${number}`}>
            <label className="settings-inline">
              <span className="settings-client-label">Client id</span>
              <input className="settings-origin" value={client.clientId} aria-invalid={problem !== undefined && client.clientId.trim() === ''} onChange={(event) => { setClient(index, (c) => ({ ...c, clientId: event.target.value })); }} />
            </label>
            {client.redirects.map((uri, at) => (
              <div key={at} className="settings-inline">
                <input className="settings-origin" value={uri} placeholder="myapp://oauth/callback" aria-label={`Redirect URI ${String(at + 1)} of ${name}`} aria-invalid={problem !== undefined && !redirectOk(uri.trim())} onChange={(event) => { setClient(index, (c) => ({ ...c, redirects: c.redirects.map((item, i) => (i === at ? event.target.value : item)) })); }} />
                <button type="button" className="ghost" aria-label={`Remove ${uri.trim() === '' ? `redirect URI ${String(at + 1)}` : uri.trim()} from ${name}`} onClick={() => { setClient(index, (c) => ({ ...c, redirects: c.redirects.filter((_item, i) => i !== at) })); }}>
                  ✕
                </button>
              </div>
            ))}
            <div className="settings-inline">
              <button type="button" onClick={() => { setClient(index, (c) => ({ ...c, redirects: [...c.redirects, ''] })); }}>
                Add redirect URI
              </button>
              <button type="button" className="ghost" onClick={() => { set((o) => ({ ...o, clients: o.clients.filter((_item, at) => at !== index) })); }}>
                Remove {name}
              </button>
            </div>
            <div className="settings-inline">
              {savedId === null ? (
                <span className="settings-note">Save to make a client secret for {name}, if your app needs one.</span>
              ) : hasSecret(savedId) ? (
                <>
                  <span className="settings-note">Has a client secret.</span>
                  <button type="button" disabled={secret.isPending} onClick={() => { setConfirm({ kind: 'make', clientId: savedId }); }}>
                    Make a new secret for {savedId}…
                  </button>
                  <button type="button" className="ghost" disabled={secret.isPending} onClick={() => { setConfirm({ kind: 'remove', clientId: savedId }); }}>
                    Remove the secret of {savedId}…
                  </button>
                </>
              ) : (
                <>
                  <span className="settings-note">No client secret: a public client with PKCE.</span>
                  <button type="button" disabled={secret.isPending} onClick={() => { secret.mutate({ kind: 'make', clientId: savedId }); }}>
                    Make a client secret for {savedId}
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}
      <div>
        <button type="button" onClick={() => { set((o) => ({ ...o, clients: [...o.clients, { saved: null, clientId: '', redirects: [''] }] })); }}>
          Add client
        </button>
      </div>
      {problem === undefined ? null : <p className="settings-problem">{problem}</p>}
      {secret.error === null ? null : <ErrorNote error={errorMessage(secret.error)} />}
      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.kind === 'remove' ? `Remove the secret of ${confirm.clientId}?` : `Make a new secret for ${confirm?.clientId ?? ''}?`}
        description={confirm?.kind === 'remove' ? 'An app that still sends the old secret can no longer sign in. Make a new one at any time.' : 'The old secret stops working at once. Put the new one in your app.'}
        confirmLabel={confirm?.kind === 'remove' ? 'Remove secret' : 'Make a new secret'}
        cancelLabel="Cancel"
        danger={confirm?.kind === 'remove'}
        onCancel={() => { setConfirm(null); }}
        onConfirm={() => {
          if (confirm !== null) secret.mutate(confirm);
          setConfirm(null);
        }}
      />
    </SettingRow>
  );
}
