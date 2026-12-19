import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { AgentActivityEntry, AgentActivityList, McpProfileName, McpSettingsInfo, McpStatus, McpToken } from '../api/admin-api.gen';
import { adminGet, adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { HelpLink } from '../guide/HelpLink';
import { keys, useAdminQuery, useBackends, useRefresh } from '../hooks/lb';
import { AGENT_TARGET_NAMES, AGENT_TARGET_WHERE, AGENT_TARGETS, agentSnippet, maskedSnippet, type AgentTarget, type AgentTransport } from '../lib/agentSnippets';
import { useRoleOn } from '../hooks/team';
import { errorMessage } from '../lib/errors';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Checkbox, RadioGroup } from '../ui/controls';
import { Skeleton } from '../ui/Skeleton';
import { AgentTokens, ConnectedAgents, ToolChips, TRANSPORT_OPTIONS } from './AgentTokens';

const PROFILES: { id: McpProfileName; name: string; about: string }[] = [
  { id: 'read-only', name: 'Read only', about: 'Agents can look at endpoints, data and logs, and change nothing.' },
  { id: 'standard', name: 'Standard', about: 'Agents can also make changes. Each batch saves a snapshot first, so you can undo it below.' },
  { id: 'full', name: 'Full', about: 'Agents can also delete, write handler code and call hosts outside this backend.' },
];

/** The running backends, the most recently opened first. */
function runningFirst(list: readonly BackendStatus[], recent: readonly string[]): BackendStatus[] {
  const rank = (path: string): number => {
    const index = recent.indexOf(path);
    return index === -1 ? recent.length : index;
  };
  return list.filter((backend) => backend.state === 'running').sort((a, b) => rank(a.path) - rank(b.path));
}

/** Copies text that the button only fetches when pressed, such as a snippet holding the token. */
function CopyFetched({ label, read }: { label: string; read: () => Promise<string> }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const copy = () => {
    read()
      .then((text) => navigator.clipboard.writeText(text))
      .then(
        () => {
          setState('done');
          window.setTimeout(() => setState('idle'), 1200);
        },
        () => {
          setState('failed');
        },
      );
  };
  return (
    <button type="button" className="ghost" onClick={copy}>
      {state === 'done' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}
    </button>
  );
}

/** Tool calls that share an undo snapshot are one batch: Undo restores the snapshot saved before the first of them. */
export function batchesOf(entries: readonly AgentActivityEntry[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of entries) if (entry.undo !== undefined && entry.ok) counts.set(entry.undo, (counts.get(entry.undo) ?? 0) + 1);
  return counts;
}

function Activity({ backend }: { backend: BackendStatus }) {
  const api = useApi();
  const refresh = useRefresh(backend.path);
  const feed = useAdminQuery<AgentActivityList>(backend.path, '/mcp/activity', { refetchInterval: 2000 });
  const [confirm, setConfirm] = useState<{ snapshot: string; changes: number } | undefined>();
  const [undone, setUndone] = useState<ReadonlySet<string>>(new Set());
  const undo = useMutation({
    mutationFn: (snapshot: string) => adminSend(api, backend.path, 'POST', `/snapshots/${encodeURIComponent(snapshot)}/restore`),
    onSuccess: async (_answer, snapshot) => {
      setUndone((previous) => new Set([...previous, snapshot]));
      setConfirm(undefined);
      await refresh();
    },
  });
  const entries = feed.data?.entries ?? [];
  const batches = batchesOf(entries);
  const offered = new Set<string>();

  return (
    <section className="card" aria-label="Agent activity">
      <h2>Agent activity</h2>
      {feed.isError ? (
        <p role="alert">{errorMessage(feed.error)}</p>
      ) : entries.length === 0 ? (
        <p className="muted">No agent has used {backend.name} since it started. Tool calls show up here as they happen.</p>
      ) : (
        <ol className="agents-feed">
          {entries.map((entry) => {
            // Undo sits on the newest call of each batch.
            const first = entry.undo !== undefined && entry.ok && !offered.has(entry.undo);
            if (first && entry.undo !== undefined) offered.add(entry.undo);
            const changes = entry.undo === undefined ? 0 : (batches.get(entry.undo) ?? 0);
            return (
              <li key={entry.id} className="agents-entry">
                <time dateTime={entry.at} className="muted">
                  {new Date(entry.at).toLocaleTimeString()}
                </time>
                <div>
                  <strong>{entry.title}</strong>
                  {!entry.ok && <span className="agents-failed"> failed</span>}
                  <p className="muted">{entry.summary}</p>
                </div>
                {first && entry.undo !== undefined && (
                  undone.has(entry.undo) ? (
                    <span className="muted">Undone</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (entry.undo !== undefined) setConfirm({ snapshot: entry.undo, changes });
                      }}
                    >
                      {changes === 1 ? 'Undo this change' : `Undo these ${String(changes)} changes`}
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ol>
      )}
      {confirm !== undefined && (
        <ConfirmDialog
          title="Undo the agent's changes?"
          confirmLabel="Undo"
          busy={undo.isPending}
          onCancel={() => {
            setConfirm(undefined);
            undo.reset();
          }}
          onConfirm={() => {
            undo.mutate(confirm.snapshot);
          }}
        >
          <p>
            {backend.name} goes back to how it was before this batch of {String(confirm.changes)} {confirm.changes === 1 ? 'change' : 'changes'}. Anything
            changed since then, by you or an agent, goes back too. A snapshot of how it is now is saved first, so you can restore it from Snapshots.
          </p>
          {undo.isError && <p role="alert">{errorMessage(undo.error)}</p>}
        </ConfirmDialog>
      )}
    </section>
  );
}

function Connect({ backend, status }: { backend: BackendStatus; status: McpStatus }) {
  const api = useApi();
  const [target, setTarget] = useState<AgentTarget>('claude-code');
  // stdio first, as G2 draws it: the agent starts the server itself and needs no address.
  const [transport, setTransport] = useState<AgentTransport>('stdio');
  const [shown, setShown] = useState<string | undefined>();
  const readToken = async (): Promise<string> => (await adminGet<McpToken>(api, backend.path, '/mcp/token')).token;
  const url = status.url;
  const http = transport === 'http' && target !== 'agents-md';
  const connection = { backend: backend.name, url: url ?? '', token: '', transport, dir: status.dir };

  return (
    <section className="card" aria-label="Connect an agent">
      <h2>Connect an agent</h2>
      {url === null ? (
        <p className="muted">Turn agent access on to get the address and setup.</p>
      ) : (
        <>
          <RadioGroup name="agent-transport" label="Transport" variant="segmented" value={transport} onChange={setTransport} options={TRANSPORT_OPTIONS.map((option) => ({ value: option.value, label: option.label }))} />
          <p className="muted">{TRANSPORT_OPTIONS.find((option) => option.value === transport)?.description}</p>
          {transport === 'http' && (
            <>
              <p>
                Address <code>{url}</code>. It answers on this computer only, and stays the same between runs.
              </p>
              <div className="row">
                <span>
                  Token <code>{shown ?? '•'.repeat(16)}</code>
                </span>
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    if (shown !== undefined) setShown(undefined);
                    else void readToken().then(setShown, () => undefined);
                  }}
                >
                  {shown === undefined ? 'Show' : 'Hide'}
                </button>
                <CopyFetched label="Copy token" read={readToken} />
              </div>
            </>
          )}
          <div role="tablist" aria-label="Agent" className="row">
            {AGENT_TARGETS.map((id) => (
              <button key={id} type="button" role="tab" aria-selected={target === id} className={target === id ? 'selected' : 'ghost'} onClick={() => setTarget(id)}>
                {AGENT_TARGET_NAMES[id]}
              </button>
            ))}
          </div>
          <p className="muted">{AGENT_TARGET_WHERE[target]}</p>
          <pre className="agents-snippet" aria-label={`${AGENT_TARGET_NAMES[target]} setup`}>
            {http ? maskedSnippet(target, connection) : agentSnippet(target, connection)}
          </pre>
          <CopyFetched
            key={`${target}-${transport}`}
            label={target === 'agents-md' ? 'Copy AGENTS.md snippet' : `Copy for ${AGENT_TARGET_NAMES[target]}`}
            read={async () => agentSnippet(target, { ...connection, token: http ? await readToken() : '' })}
          />
          {http && <p className="muted">The copy holds the shared token. Keep it out of files you commit, or add an agent above to give it its own.</p>}
          {transport === 'stdio' && target !== 'agents-md' && <p className="muted">An agent token goes in the {`TEMPO_MCP_TOKEN`} environment variable; Add agent shows the setup with it.</p>}
        </>
      )}
    </section>
  );
}

function Access({ status, running }: { status: McpStatus; running: readonly BackendStatus[] }) {
  const api = useApi();
  const queryClient = useQueryClient();
  // The settings belong to this computer, so every running backend applies them, and each opens or closes its endpoint.
  const save = useMutation({
    mutationFn: async (change: Partial<McpSettingsInfo>) => {
      for (const backend of running) await adminSend(api, backend.path, 'PUT', '/mcp/settings', change);
    },
    onSettled: async () => {
      await Promise.all(running.map((backend) => queryClient.invalidateQueries({ queryKey: keys.of(backend.path) })));
    },
  });
  const change = (value: Partial<McpSettingsInfo>) => {
    save.mutate(value);
  };
  const settings = status.settings;
  const on = status.tools.filter((tool) => tool.allowed).length;

  return (
    <section className="card" aria-label="Agent access">
      <h2>Agent access</h2>
      <label className="md-check-row">
        <Checkbox checked={settings.enabled} disabled={save.isPending} onChange={(event) => change({ enabled: event.target.checked })} />
        Let coding agents connect over MCP
      </label>
      <div className="md-field-group">
        <h3 className="md-field-title">What agents may do</h3>
        <RadioGroup
          name="mcp-profile"
          label="What agents may do"
          disabled={save.isPending}
          value={settings.profile}
          onChange={(profile) => { change({ profile }); }}
          options={PROFILES.map((profile) => ({ value: profile.id, label: profile.name, description: profile.about }))}
        />
      </div>
      <p className="muted">
        {String(on)} of {String(status.tools.length)} tools are on. These settings apply to every backend on this computer.
      </p>
      <ToolChips status={status} profile={settings.profile} />
      {save.isError && <p role="alert">{errorMessage(save.error)}</p>}
    </section>
  );
}

/** MCP off: one action that turns it on, and Learn more (UX-20, guide kit rule 1). */
function McpOff({ backend, running }: { backend: BackendStatus; running: readonly BackendStatus[] }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const turnOn = useMutation({
    mutationFn: async () => {
      for (const one of running) await adminSend(api, one.path, 'PUT', '/mcp/settings', { enabled: true });
    },
    onSettled: async () => {
      await Promise.all(running.map((one) => queryClient.invalidateQueries({ queryKey: keys.of(one.path) })));
    },
  });
  return (
    <section className="signal-empty agents-off" aria-label="MCP is off">
      <h2>MCP is off</h2>
      <p className="muted">Agents connect to a running backend over MCP. Turning it on applies to every backend on this computer.</p>
      <div className="signal-actions">
        <button type="button" className="primary" disabled={turnOn.isPending} onClick={() => { turnOn.mutate(); }}>
          Turn on MCP for {backend.name}
        </button>
        <HelpLink page="ai-agents">Learn more</HelpLink>
      </div>
      {turnOn.isError && <p role="alert">{errorMessage(turnOn.error)}</p>}
    </section>
  );
}

/** The Agents place: the AI & MCP page (T17.G4). Settings, setup snippets and the activity feed of one running backend. */
export function AgentsScreen({ recent }: { recent: readonly string[] }) {
  const backends = useBackends();
  const running = runningFirst(backends.data ?? [], recent);
  const [chosen, setChosen] = useState<string | undefined>();
  const backend = running.find((candidate) => candidate.path === chosen) ?? running[0];
  const status = useAdminQuery<McpStatus>(backend?.path ?? '', '/mcp', { enabled: backend !== undefined });
  const owner = useRoleOn(backend?.path ?? '') === 'owner';

  return (
    <div className="screen agents-screen">
      <h1>Agents</h1>
      <p>
        Let a coding agent such as Claude Code, Codex or Cursor read a running backend and change it while it writes your app.{' '}
        <HelpLink page="ai-agents">How agents connect</HelpLink>
      </p>
      {backend === undefined ? (
        backends.isLoading ? <Skeleton label="Reading the backends" variant="list" rows={3} /> : <p className="muted">Start a backend to connect an agent to it.</p>
      ) : (
        <>
          {running.length > 1 && (
            // A plain left-aligned form row, like every other field (UX-20).
            <div className="agents-backend-row">
              <label htmlFor="agents-backend">Backend</label>
              <select id="agents-backend" value={backend.path} onChange={(event) => setChosen(event.target.value)}>
                {running.map((candidate) => (
                  <option key={candidate.path} value={candidate.path}>
                    {candidate.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {status.isError ? (
            <p role="alert">{errorMessage(status.error)}</p>
          ) : status.data === undefined ? (
            <Skeleton label="Reading the agent settings" variant="settings" rows={3} />
          ) : !status.data.available ? (
            <p className="muted">{status.data.reason ?? `${backend.name} does not serve MCP.`}</p>
          ) : !status.data.settings.enabled ? (
            <McpOff backend={backend} running={running} />
          ) : (
            <>
              <Access status={status.data} running={running} />
              {owner && <AgentTokens backend={backend} status={status.data} />}
              <Connect backend={backend} status={status.data} />
              {owner && <ConnectedAgents backend={backend} />}
              <Activity backend={backend} />
            </>
          )}
        </>
      )}
    </div>
  );
}
