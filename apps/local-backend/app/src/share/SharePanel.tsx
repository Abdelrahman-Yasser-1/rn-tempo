import { useId, useState } from 'react';

import type { ActiveShare, ShareExpiry, ShareVisibility } from '../api/admin-api.gen';
import type { BackendStatus } from '../api/types';
import { HelpLink } from '../guide/HelpLink';
import { errorMessage } from '../lib/errors';
import { CopyButton } from '../ui/CopyButton';
import { QrCode } from '../ui/QrCode';
import { CLOUDFLARED_DOWNLOADS, installCommand, readTeamServer, saveTeamServer } from './teamServer';
import { EXPIRY_NAMES, VISIBILITY_NAMES, endedReason, expiresText, useShare, type ShareRequest } from './useShare';
import { Checkbox, RadioGroup } from '../ui/controls';

const VISIBILITY_ABOUT: Record<ShareVisibility, string> = {
  private: 'The link carries a key. Only people you give it to can use it.',
  team: 'People with an account on your team server open it with their own team token.',
  public: 'No key. Anyone who finds the address can call your backend.',
};
const VISIBILITIES: readonly ShareVisibility[] = ['private', 'team', 'public'];
const EXPIRIES: readonly ShareExpiry[] = ['1h', '8h', '24h', 'never'];

/** The open link: the address with its QR and Copy, what it allows, and Stop sharing. */
export function ActiveShareView({
  backend,
  share,
  onRevoke,
  revoking,
}: {
  backend: BackendStatus;
  share: ActiveShare;
  onRevoke: () => void;
  revoking: boolean;
}) {
  return (
    <div className="share-active">
      <p>
        <strong>{backend.name} is shared.</strong> The link stops {expiresText(share)}.
      </p>
      {share.warning && (
        <p className="share-warning" role="note">
          {share.warning}
        </p>
      )}
      <div className="signal-qr">
        <QrCode text={share.link} label={`QR code for the share link of ${backend.name}`} />
        <div className="stack">
          <p className="share-link">
            <code>{share.link}</code> <CopyButton text={share.link} label="Copy link" />
          </p>
          <ul className="share-facts" aria-label="Link details">
            <li>
              <span className="signal-muted">Who can open it</span> {VISIBILITY_NAMES[share.visibility]}
              {share.relay !== null && <span className="signal-muted"> on {share.relay}</span>}
            </li>
            <li>
              <span className="signal-muted">Requests</span>{' '}
              {share.readOnly ? 'Read only (GET and HEAD)' : 'All methods'}, up to {String(share.rateLimitPerMinute)} a minute
            </li>
            <li>
              <span className="signal-muted">Used</span> {share.requests === 1 ? '1 request' : `${String(share.requests)} requests`} so far
            </li>
          </ul>
        </div>
      </div>
      <div className="actions">
        <button type="button" className="danger" disabled={revoking} onClick={onRevoke}>
          {revoking ? 'Stopping…' : 'Stop sharing'}
        </button>
      </div>
    </div>
  );
}

/**
 * Share a link (T17.I3): pick who can open it, how long it lives and whether it is read only, then the link with its
 * QR and Copy. Used by the Share dialog, the Connect sheet's Share tab and the Share place.
 */
export function SharePanel({ backend }: { backend: BackendStatus }) {
  const ids = useId();
  const { enabled, status, share, start, revoke } = useShare(backend);
  const [visibility, setVisibility] = useState<ShareVisibility>('private');
  const [expiry, setExpiry] = useState<ShareExpiry>('1h');
  const [readOnly, setReadOnly] = useState(false);
  /** The team server shared through before. Team members is offered only once there is one (M18). */
  const [teamServer, setTeamServer] = useState<string | null>(readTeamServer);
  const [adding, setAdding] = useState(false);
  const [server, setServer] = useState(teamServer ?? '');
  const [token, setToken] = useState('');

  if (!enabled) return <p>Start {backend.name} to share a link to it.</p>;
  if (status.isError) return <p role="alert">{errorMessage(status.error)}</p>;
  if (status.data === undefined) return <p role="status">Checking the share link…</p>;
  if (share !== null)
    return (
      <>
        <ActiveShareView
          backend={backend}
          share={share}
          revoking={revoke.isPending}
          onRevoke={() => {
            revoke.mutate();
          }}
        />
        {revoke.isError && <p role="alert">{errorMessage(revoke.error)}</p>}
      </>
    );

  const provider = status.data.provider;
  // A team link goes through the team server, so it needs no tunnel program on this computer.
  const blocked = visibility !== 'team' && !provider.available;
  const teamMissing = visibility === 'team' && (server.trim() === '' || token.trim() === '');
  const submit = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    if (blocked || teamMissing || start.isPending) return;
    const request: ShareRequest = {
      visibility,
      expiry,
      readOnly,
      ...(visibility === 'team' ? { team: { server: server.trim(), token: token.trim() } } : {}),
    };
    start.mutate(request, {
      onSuccess: () => {
        setToken('');
        if (visibility === 'team') {
          saveTeamServer(server.trim());
          setTeamServer(server.trim());
        }
      },
    });
  };
  const last = status.data.lastEnded;
  return (
    <form className="stack share-form" onSubmit={submit} aria-label={`Share ${backend.name}`}>
      <p className="signal-muted">
        Give a tester, a designer or a phone on mobile data a link to {backend.name}&apos;s API. The admin API and AI agents
        are never shared.
      </p>
      {last && (
        <p className="signal-muted" role="status">
          The last link ended because {endedReason(last.reason)}.
        </p>
      )}
      <div className="md-field-group">
        <h3 className="md-field-title">Who can open it</h3>
        <RadioGroup
          name={`${ids}-visibility`}
          label="Who can open it"
          disabled={start.isPending}
          value={visibility}
          onChange={setVisibility}
          options={VISIBILITIES.filter((value) => value !== 'team' || teamServer !== null).map((value) => ({ value, label: VISIBILITY_NAMES[value], description: VISIBILITY_ABOUT[value] }))}
        />
      </div>
      {teamServer !== null ? null : adding ? (
        <div className="row">
          <label className="stack tight">
            Team server
            <input type="url" value={server} placeholder="https://team.example.com" autoComplete="url" onChange={(event) => { setServer(event.target.value); }} />
          </label>
          <button
            type="button"
            disabled={!/^https?:\/\/\S+$/.test(server.trim())}
            onClick={() => {
              saveTeamServer(server.trim());
              setTeamServer(server.trim());
              setVisibility('team');
              setAdding(false);
            }}
          >
            Use this server
          </button>
        </div>
      ) : (
        <p>
          <button type="button" className="link" onClick={() => { setAdding(true); }}>
            Share through a team server…
          </button>
        </p>
      )}
      {visibility === 'public' && (
        <p className="share-warning" role="note">
          A public link has no key. Share it only for data you don&apos;t mind anyone seeing.
        </p>
      )}
      {visibility === 'team' && (
        <div className="stack">
          <label className="stack tight">
            Team server
            <input
              type="url"
              value={server}
              placeholder="https://team.example.com"
              autoComplete="url"
              disabled={start.isPending}
              onChange={(event) => {
                setServer(event.target.value);
              }}
            />
          </label>
          <label className="stack tight">
            Your team token
            <input
              type="password"
              value={token}
              autoComplete="off"
              disabled={start.isPending}
              onChange={(event) => {
                setToken(event.target.value);
              }}
            />
          </label>
          <p className="signal-muted">Make a team token under your profile on the team server. It is used for this link only and is not saved.</p>
        </div>
      )}
      <label className="row">
        Stop the link after
        <select
          value={expiry}
          disabled={start.isPending}
          onChange={(event) => {
            setExpiry(event.target.value as ShareExpiry);
          }}
        >
          {EXPIRIES.map((value) => (
            <option key={value} value={value}>
              {EXPIRY_NAMES[value]}
            </option>
          ))}
        </select>
      </label>
      <label className="md-check-row">
        <Checkbox
          checked={readOnly}
          disabled={start.isPending}
          onChange={(event) => {
            setReadOnly(event.target.checked);
          }}
        />
        Read only: let through GET and HEAD requests only
      </label>
      {blocked && (
        <div className="share-missing" role="alert" id={`${ids}-why`}>
          <p>{provider.reason ?? `${provider.name} can't run on this computer.`}</p>
          {provider.name === 'cloudflared' ? (
            <>
              {installCommand() === null ? null : (
                <p className="share-command">
                  <code>{installCommand()}</code> <CopyButton text={installCommand() ?? ''} name="Copy the install command" />
                </p>
              )}
              <p>
                <a href={CLOUDFLARED_DOWNLOADS} target="_blank" rel="noreferrer noopener">
                  Other ways to install cloudflared
                </a>{' '}
                <CopyButton text={CLOUDFLARED_DOWNLOADS} label="Copy link" name="Copy the download link" />
              </p>
            </>
          ) : null}
        </div>
      )}
      {start.isError && <p role="alert">{errorMessage(start.error)}</p>}
      <p className="signal-muted">The link stops when you stop {backend.name} or quit the app.</p>
      <div className="actions">
        <HelpLink page="share-a-backend">How share links work</HelpLink>
        <span className="signal-grow" />
        <button type="submit" className="primary" disabled={blocked || teamMissing || start.isPending} {...(blocked ? { 'aria-describedby': `${ids}-why`, title: 'Install cloudflared first' } : {})}>
          {start.isPending ? 'Opening the link…' : 'Share'}
        </button>
      </div>
    </form>
  );
}
