import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { KEY_SCOPES, type ApiKeyInfo, type KeyScope, type TeamApi } from '../api/team';
import { ConfirmDialog } from '../components';
import { ErrorNote } from '../ui/bits';

import { OneTimeValue } from './OneTimeValue';
import { SettingRow } from './parts';
import { Skeleton } from '../ui/Skeleton';

const SCOPE_HELP: Record<KeyScope, string> = {
  'read-definition': 'Reads the definition and the snapshot, for the test kit and CI.',
  sessions: 'Starts CI sessions, a temporary copy of this backend per run. Automated tests lists these keys too.',
  admin: "Calls this backend's admin API like an admin.",
  public: 'Lets an app call the public API when this backend asks for an access key.',
};

/**
 * API keys of one backend (S7): each with its scope, the start of the key and when it was last used. A new key is in
 * the create response once and is shown once; the server keeps only its hash. Revoking asks first and cannot be undone.
 * The list shares its cache with the CI session keys under Automated tests, so both stay in step.
 */
export function TeamKeys({ team, backend }: { team: TeamApi; backend: string }) {
  const queryClient = useQueryClient();
  const queryKey = ['team', backend, 'keys'];
  const keys = useQuery({ queryKey, queryFn: () => team.apiKeys(backend) });
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const [name, setName] = useState('');
  const [scope, setScope] = useState<KeyScope>('read-definition');
  const [made, setMade] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<ApiKeyInfo | null>(null);
  const helpId = useId();
  const create = useMutation({
    mutationFn: () => team.createApiKey(backend, { name: name.trim(), scope }),
    onSuccess: async (result) => {
      setMade(result.key);
      setName('');
      await refresh();
    },
  });
  const revoke = useMutation({ mutationFn: (item: ApiKeyInfo) => team.revokeApiKey(backend, item.id), onSuccess: refresh });

  return (
    <>
      <SettingRow wide label="API keys" help="For CI and tools. A key works on this backend only, with the scope you pick. Send it as Authorization: Bearer tlb_…, or as x-tempo-access-key for the public scope.">
        <ErrorNote error={keys.error ?? create.error ?? revoke.error} />
        {made === null ? null : <OneTimeValue title="New API key" value={made} note="Copy the key now. It is stored hashed and cannot be shown again." onDone={() => { setMade(null); }} />}
        {keys.data === undefined ? (
          keys.isError ? null : <Skeleton label="Reading the keys" />
        ) : keys.data.length === 0 ? (
          <p className="settings-note">No API keys yet.</p>
        ) : (
          <table className="settings-table" aria-label="API keys">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Scope</th>
                <th scope="col">Key</th>
                <th scope="col">Made by</th>
                <th scope="col">Last used</th>
                <th scope="col">
                  <span className="signal-sr-only">Revoke</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {keys.data.map((item) => (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>{item.scope}</td>
                  <td>
                    <code>{item.prefix}…</code>
                  </td>
                  <td>{item.createdBy}</td>
                  <td>{item.revokedAt !== null ? 'Revoked' : item.lastUsedAt === null ? 'Never' : new Date(item.lastUsedAt).toLocaleString()}</td>
                  <td>
                    {item.revokedAt !== null ? null : (
                      <button type="button" className="ghost" aria-label={`Revoke ${item.name}`} onClick={() => { setRevoking(item); }}>
                        Revoke…
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SettingRow>
      <SettingRow label="Create a key" help="Name it after what uses it, such as CI or a script, so you know what stops when you revoke it.">
        <form
          className="settings-subform"
          aria-label="New API key"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
          <div className="settings-inline">
            <label className="settings-field settings-grow">
              Key name
              <input value={name} placeholder="CI" autoComplete="off" onChange={(event) => { setName(event.target.value); }} />
            </label>
            <label className="settings-field">
              Scope
              <select value={scope} aria-describedby={helpId} onChange={(event) => { setScope(event.target.value as KeyScope); }}>
                {KEY_SCOPES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p id={helpId} className="settings-note">
            {SCOPE_HELP[scope]}
          </p>
          <div>
            <button type="submit" className="primary" disabled={name.trim() === '' || create.isPending}>
              Create key
            </button>
          </div>
        </form>
      </SettingRow>
      <ConfirmDialog
        open={revoking !== null}
        title="Revoke this key?"
        description={`Anything that uses ${revoking?.name ?? 'it'} stops working right away. This cannot be undone.`}
        confirmLabel="Revoke"
        cancelLabel="Cancel"
        danger
        onCancel={() => { setRevoking(null); }}
        onConfirm={() => {
          if (revoking !== null) revoke.mutate(revoking);
          setRevoking(null);
        }}
      />
    </>
  );
}
