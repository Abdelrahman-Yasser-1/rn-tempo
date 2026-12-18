import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';

import type { McpAgent, McpAgentCreated, McpConnection, McpProfileName, McpStatus } from '../api/admin-api.gen';
import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { StatusChip } from '../components';
import { keys, useAdminQuery } from '../hooks/lb';
import { AGENT_TARGET_NAMES, AGENT_TARGETS, agentSnippet, type AgentTarget, type AgentTransport } from '../lib/agentSnippets';
import { toolsForProfile, usedText } from '../lib/agentTools';
import { errorMessage } from '../lib/errors';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { CopyButton } from '../ui/CopyButton';
import { Modal } from '../ui/Modal';
import { RadioGroup } from '../ui/controls';

export const PROFILE_NAMES: Record<McpProfileName, string> = { 'read-only': 'Read only', standard: 'Standard', full: 'Full' };
const PROFILE_ABOUT: Record<McpProfileName, string> = {
  'read-only': 'Looks at endpoints, data and logs. Changes nothing.',
  standard: 'Also makes changes. Each batch saves a snapshot first.',
  full: 'Also deletes, writes handler code and calls other hosts.',
};
const PROFILES: readonly McpProfileName[] = ['read-only', 'standard', 'full'];
const SHOWN_TOOLS = 12;

export const TRANSPORT_OPTIONS = [
  { value: 'stdio' as const, label: 'stdio', description: 'The agent starts the server itself, on this computer.' },
  { value: 'http' as const, label: 'HTTP', description: 'The agent connects to the address below.' },
];

/** The tools a profile gives an agent, as chips (G2). */
export function ToolChips({ status, profile }: Readonly<{ status: McpStatus; profile: McpProfileName }>) {
  const tools = toolsForProfile(profile, status.tools);
  const shown = tools.slice(0, SHOWN_TOOLS);
  return (
    <div className="agents-tools">
      <span className="agents-label">{`Tools agents get · ${String(tools.length)}`}</span>
      <ul className="agents-chips" aria-label={`Tools of the ${PROFILE_NAMES[profile]} profile`}>
        {shown.map((tool) => (
          <li key={tool.name} className="content-chip" title={tool.title}>
            {tool.name}
          </li>
        ))}
        {tools.length > shown.length ? <li className="content-chip">{`+${String(tools.length - shown.length)} more`}</li> : null}
      </ul>
    </div>
  );
}

/** The one place a new token is shown: with Copy, and the setup for each agent already holding it. */
function Issued({ backend, status, agent, profile, onDone }: Readonly<{ backend: BackendStatus; status: McpStatus; agent: McpAgentCreated; profile: McpProfileName; onDone: () => void }>) {
  const ids = useId();
  const [transport, setTransport] = useState<AgentTransport>('stdio');
  const [target, setTarget] = useState<AgentTarget>('claude-code');
  const text = agentSnippet(target, { backend: backend.name, url: status.url ?? '', token: agent.token, transport, dir: status.dir });
  return (
    <div className="stack">
      <div role="group" aria-label="New agent token" className="settings-subform settings-once">
        <strong>{`Token for ${agent.name}`}</strong>
        <p className="settings-note warn">Copy it now. It is shown only once; Mockyard keeps a hash.</p>
        <p className="share-link">
          <code>{agent.token}</code> <CopyButton text={agent.token} name="Copy the agent token" />
        </p>
      </div>
      <RadioGroup name={`${ids}-transport`} label="Transport" variant="segmented" value={transport} onChange={setTransport} options={TRANSPORT_OPTIONS.map((option) => ({ value: option.value, label: option.label }))} />
      <RadioGroup name={`${ids}-target`} label="Agent" variant="segmented" value={target} onChange={setTarget} options={AGENT_TARGETS.filter((id) => id !== 'agents-md').map((id) => ({ value: id, label: AGENT_TARGET_NAMES[id] }))} />
      <pre className="agents-snippet" aria-label={`${AGENT_TARGET_NAMES[target]} setup with the new token`}>{text}</pre>
      <ToolChips status={status} profile={profile} />
      <div className="actions">
        <CopyButton text={text} label="Copy setup" name={`Copy the ${AGENT_TARGET_NAMES[target]} setup`} />
        <span className="signal-grow" />
        <button type="button" className="primary" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}

/** Add agent (G2): a name and a profile, then the token once. */
function AddAgent({ backend, status, defaultProfile, onClose }: Readonly<{ backend: BackendStatus; status: McpStatus; defaultProfile: McpProfileName; onClose: () => void }>) {
  const api = useApi();
  const queryClient = useQueryClient();
  const ids = useId();
  const [name, setName] = useState('');
  const [profile, setProfile] = useState<McpProfileName>(defaultProfile);
  const [created, setCreated] = useState<McpAgentCreated | null>(null);
  const create = useMutation({
    mutationFn: () => adminSend<McpAgentCreated>(api, backend.path, 'POST', '/mcp/agents', { name: name.trim(), profile }),
    onSuccess: async (agent) => {
      setCreated(agent);
      await queryClient.invalidateQueries({ queryKey: keys.admin(backend.path, '/mcp/agents') });
    },
  });
  const valid = name.trim() !== '' && name.trim().length <= 64 && !name.includes('\n');
  return (
    <Modal title="Add agent" onClose={onClose}>
      {created !== null ? (
        <Issued backend={backend} status={status} agent={created} profile={profile} onDone={onClose} />
      ) : (
        <form
          className="stack"
          aria-label="Add agent"
          onSubmit={(event) => {
            event.preventDefault();
            if (valid && !create.isPending) create.mutate();
          }}
        >
          <label className="stack tight" htmlFor={`${ids}-name`}>
            Name
            <input id={`${ids}-name`} value={name} maxLength={64} placeholder="claude-code" autoComplete="off" disabled={create.isPending} onChange={(event) => { setName(event.target.value); }} />
          </label>
          <RadioGroup
            name={`${ids}-profile`}
            label="What this agent may do"
            disabled={create.isPending}
            value={profile}
            onChange={setProfile}
            options={PROFILES.map((value) => ({ value, label: PROFILE_NAMES[value], description: PROFILE_ABOUT[value] }))}
          />
          <p className="signal-muted">The app&apos;s own setting can only narrow this further.</p>
          {create.isError && <p role="alert">{errorMessage(create.error)}</p>}
          <div className="actions">
            <span className="signal-grow" />
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary" disabled={!valid || create.isPending}>
              {create.isPending ? 'Making the token…' : 'Make token'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/**
 * Named agent tokens (M19, G2): each agent has its own token, its profile and when it last called, and Revoke stops that
 * agent only. The token is shown once, when it is made. Owner only, as the engine's routes are.
 */
export function AgentTokens({ backend, status }: Readonly<{ backend: BackendStatus; status: McpStatus }>) {
  const api = useApi();
  const queryClient = useQueryClient();
  const agents = useAdminQuery<McpAgent[]>(backend.path, '/mcp/agents', { refetchInterval: 10_000 });
  const [adding, setAdding] = useState(false);
  const [revoking, setRevoking] = useState<McpAgent | null>(null);
  const revoke = useMutation({
    mutationFn: (agent: McpAgent) => adminSend(api, backend.path, 'DELETE', `/mcp/agents/${encodeURIComponent(agent.id)}`),
    onSuccess: async () => {
      setRevoking(null);
      await queryClient.invalidateQueries({ queryKey: keys.admin(backend.path, '/mcp/agents') });
    },
  });
  return (
    <section className="card" aria-label="Agent tokens">
      <div className="agents-head">
        <h2>Agents</h2>
        <button type="button" className="primary" onClick={() => { setAdding(true); }}>
          Add agent
        </button>
      </div>
      {agents.isError ? (
        <p role="alert">{errorMessage(agents.error)}</p>
      ) : agents.data === undefined ? null : agents.data.length === 0 ? (
        <p className="muted">No agent has its own token yet. Add one so you can stop it without stopping the others.</p>
      ) : (
        <ul className="agents-tokens" aria-label="Agent tokens">
          {agents.data.map((agent) => (
            <li key={agent.id} className="agents-token">
              <span className="agents-token-name">{agent.name}</span>
              <span className="content-chip">{PROFILE_NAMES[agent.profile]}</span>
              <span className="muted">{usedText(agent.lastUsedAt)}</span>
              <span className="signal-grow" />
              <button type="button" className="danger" aria-label={`Revoke ${agent.name}`} onClick={() => { setRevoking(agent); }}>
                Revoke
              </button>
            </li>
          ))}
        </ul>
      )}
      {adding ? <AddAgent backend={backend} status={status} defaultProfile={status.settings.profile} onClose={() => { setAdding(false); }} /> : null}
      {revoking === null ? null : (
        <ConfirmDialog
          title={`Revoke ${revoking.name}?`}
          confirmLabel="Revoke"
          busy={revoke.isPending}
          onCancel={() => {
            setRevoking(null);
            revoke.reset();
          }}
          onConfirm={() => {
            revoke.mutate(revoking);
          }}
        >
          <p>{revoking.name} stops working at once. Other agents keep working. Its token cannot be made again.</p>
          {revoke.isError && <p role="alert">{errorMessage(revoke.error)}</p>}
        </ConfirmDialog>
      )}
    </section>
  );
}

/** Who has called this backend's MCP endpoint since it started: live (seen in the last minute) or idle (G2). */
export function ConnectedAgents({ backend }: Readonly<{ backend: BackendStatus }>) {
  const connections = useAdminQuery<McpConnection[]>(backend.path, '/mcp/connections', { refetchInterval: 5000 });
  const list = connections.data ?? [];
  return (
    <section className="card" aria-label="Connected agents">
      <h2>Connected</h2>
      {connections.isError ? (
        <p role="alert">{errorMessage(connections.error)}</p>
      ) : list.length === 0 ? (
        <p className="muted">No agent has connected to {backend.name} since it started.</p>
      ) : (
        <ul className="agents-tokens" aria-label="Connected agents">
          {list.map((connection) => (
            <li key={`${connection.agentId ?? 'shared'}-${connection.transport}`} className="agents-token">
              <span className="agents-token-name">{connection.name}</span>
              <span className="content-chip">{connection.transport === 'stdio' ? 'stdio' : 'HTTP'}</span>
              {connection.live ? <StatusChip tone="ok" icon="●" text="live" /> : <StatusChip tone="neutral" icon="○" text="idle" />}
              <span className="muted">{`seen ${new Date(connection.lastSeenAt).toLocaleTimeString()}`}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
