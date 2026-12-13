import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { GeneratedTypes } from '../api/admin-api.gen';
import { adminGet } from '../api/client';
import { useApi, useCapabilities } from '../api/context';
import type { BackendStatus, ContractReport } from '../api/types';
import { BRAND } from '../brand';
import { keys } from '../hooks/lb';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import { Modal } from '../ui/Modal';

import { parseReport } from './backup';
import { SettingRow } from './parts';

function ReportView({ report }: { report: ContractReport }) {
  const problems = report.missing.length + report.methodMismatches.length + report.differences.length;
  const rows = [
    ...report.missing.map((item) => ({ key: `missing ${item.method} ${item.path}`, what: `${item.method} ${item.path}`, why: 'Missing from this backend.' })),
    ...report.methodMismatches.map((item) => ({ key: `method ${item.method} ${item.path}`, what: `${item.method} ${item.path}`, why: `Exists here as ${item.backendMethods.join(', ')}.` })),
    ...report.differences.map((item) => ({ key: `diff ${item.method} ${item.path} ${item.status} ${item.property} ${item.kind}`, what: `${item.method} ${item.path}`, why: item.message })),
  ];
  return (
    <div aria-label="Check result">
      <p className={report.ok ? 'settings-note pass' : 'settings-note fail'} role="status">
        {report.ok ? `No differences. Every endpoint in the file is here and its responses fit (${String(report.counts.matched)} checked).` : `${String(problems)} ${problems === 1 ? 'difference' : 'differences'} from the file.`}
      </p>
      {rows.length === 0 ? null : (
        <table className="settings-table" aria-label="Differences">
          <thead>
            <tr>
              <th scope="col">Endpoint</th>
              <th scope="col">Difference</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <td>
                  <code>{row.what}</code>
                </td>
                <td>{row.why}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {report.unchecked.length === 0 ? null : <p className="settings-note">{report.unchecked.length} responses could not be compared, for example ones made by custom code.</p>}
      {report.extra.length === 0 ? null : <p className="settings-note">{report.extra.length} endpoints exist only here. That is fine.</p>}
    </div>
  );
}

/** Remove asks for the backend's name before it goes ahead, as removing stops the backend and takes it off the list. */
function RemoveDialog({ backend, web, onClose, onRemoved }: { backend: BackendStatus; web: boolean; onClose: () => void; onRemoved: () => void }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState('');
  const remove = useMutation({
    mutationFn: () => api.removeBackend(backend.path),
    onSuccess: async () => {
      queryClient.setQueryData<BackendStatus[]>(keys.backends, (previous) => previous?.filter((item) => item.path !== backend.path));
      onRemoved();
      await queryClient.invalidateQueries({ queryKey: keys.backends });
    },
  });
  const matches = typed.trim() === backend.name;
  return (
    <Modal title={`Remove ${backend.name}?`} onClose={onClose}>
      <form
        className="settings-subform"
        aria-label={`Remove ${backend.name}`}
        onSubmit={(event) => {
          event.preventDefault();
          if (matches) remove.mutate();
        }}
      >
        <p>
          {backend.state === 'running' ? `${backend.name} stops and` : backend.name} disappears from the list.{' '}
          {web ? 'Its folder and all its data stay in the backends directory of the server, and you can open it again later.' : 'Its folder and all its data stay on your disk, and you can open it again later.'}
        </p>
        <label className="settings-field">
          Type {backend.name} to confirm
          <input value={typed} autoComplete="off" onChange={(event) => { setTyped(event.target.value); }} />
        </label>
        <ErrorNote error={remove.error === null ? null : errorMessage(remove.error)} />
        <div className="settings-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="danger" disabled={!matches || remove.isPending}>
            Remove from list
          </button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Backup (S8): export and restore, the OpenAPI check, TypeScript types, the backend's folder, and Remove in its own red
 * block. Restoring always goes into a new folder, so it overwrites nothing. Remove asks for the name first; the folder
 * stays where it is.
 */
export function BackupSection({ backend, onOpen, onRemoved }: { backend: BackendStatus; onOpen: (path: string) => void; onRemoved: () => void }) {
  const api = useApi();
  const { reveal: canReveal, mode } = useCapabilities();
  const web = mode === 'web';
  const running = backend.state === 'running';
  const [note, setNote] = useState<string | null>(null);
  const [report, setReport] = useState<ContractReport | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const backup = useMutation({
    mutationFn: () => api.exportSnapshot(backend.path),
    onSuccess: (saved) => {
      if (saved !== null) setNote(`Backup saved to ${saved}. It holds definitions, data and media, but no passwords for the server or certificates.`);
    },
  });
  const restore = useMutation({
    mutationFn: () => api.restoreSnapshot(),
    onSuccess: (restored) => {
      if (restored !== null) {
        setNote(`Restored into ${restored.path}.`);
        onOpen(restored.path);
      }
    },
  });
  const check = useMutation({
    mutationFn: () => api.checkOpenapi(backend.path),
    onSuccess: (output) => {
      setReport(null);
      setFailure(null);
      if (output === null) return;
      const parsed = parseReport(output.stdout);
      if (parsed === null) {
        const prefix = `${BRAND.packages.cliUsageName}: `;
        const message = output.stderr.startsWith(prefix) ? output.stderr.slice(prefix.length) : output.stderr;
        setFailure(message.trim() || 'That file could not be checked.');
      } else setReport(parsed);
    },
  });
  const types = useMutation({
    mutationFn: async () => {
      const generated = await adminGet<GeneratedTypes>(api, backend.path, '/types');
      return api.saveExport(generated.fileName.replace(/\.ts$/, ''), 'ts', generated.text);
    },
  });
  const reveal = useMutation({ mutationFn: () => api.reveal(backend.path, 'folder') });

  return (
    <>
      <SettingRow label="Export" help="One file with the definitions, the data and the media. It holds no passwords for the server and no certificates.">
        <div className="settings-actions">
          <button type="button" disabled={backup.isPending} onClick={() => { backup.mutate(); }}>
            Export backup…
          </button>
        </div>
      </SettingRow>
      <SettingRow label="Restore" help="Opens a backup as a new backend in a new folder, so nothing is overwritten. The restored backend gets a new signing secret, so old tokens stop working.">
        <div className="settings-actions">
          <button type="button" disabled={restore.isPending} onClick={() => { restore.mutate(); }}>
            Restore into new folder…
          </button>
        </div>
        {note === null ? null : (
          <p className="settings-note pass" role="status">
            {note}
          </p>
        )}
        <ErrorNote error={backup.error ?? restore.error} />
      </SettingRow>
      <SettingRow label="Check against OpenAPI" help="Compares this backend with a contract such as your real API's openapi.json, and lists what is missing or different.">
        <div className="settings-actions">
          <button type="button" disabled={check.isPending} onClick={() => { check.mutate(); }}>
            Check against OpenAPI file…
          </button>
        </div>
        <ErrorNote error={failure ?? (check.error === null ? null : errorMessage(check.error))} />
        {report === null ? null : <ReportView report={report} />}
      </SettingRow>
      <SettingRow label="TypeScript types" help="One file with a type for each collection, content type, request and response, for the app that calls this backend. Save it again after the backend changes.">
        {running ? (
          <div className="settings-actions">
            <button type="button" disabled={types.isPending} onClick={() => { types.mutate(); }}>
              Save TypeScript types…
            </button>
          </div>
        ) : (
          <p className="settings-note">Start {backend.name} to save its types.</p>
        )}
        {types.data === undefined || types.data === null ? null : (
          <p className="settings-note pass" role="status">
            Saved to {types.data}.
          </p>
        )}
        <ErrorNote error={types.error === null ? null : errorMessage(types.error)} />
      </SettingRow>
      <SettingRow label="Folder" help={canReveal ? 'Where this backend keeps its files.' : 'A browser cannot open it in a file manager; use Export backup to get its files.'}>
        <div className="settings-inline">
          <code className="settings-secret">{backend.path}</code>
          {canReveal ? (
            <button type="button" onClick={() => { reveal.mutate(); }}>
              Open folder
            </button>
          ) : null}
        </div>
        <ErrorNote error={reveal.error} />
      </SettingRow>
      <div className="settings-danger" role="group" aria-label="Remove this backend">
        <strong>Remove this backend</strong>
        <p>
          {running ? `Stops ${backend.name} and removes it` : `Removes ${backend.name}`} from the list. The folder and its data stay {web ? 'in the backends directory of the server' : 'on disk'}, so you can open it again.
        </p>
        <div className="settings-actions">
          <button type="button" className="danger" onClick={() => { setRemoving(true); }}>
            Remove…
          </button>
        </div>
      </div>
      {removing ? <RemoveDialog backend={backend} web={web} onClose={() => { setRemoving(false); }} onRemoved={onRemoved} /> : null}
    </>
  );
}
