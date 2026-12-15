import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { useApi } from '../api/context';
import type { AuditEntry, TeamApi } from '../api/team';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';

import { actorKind, auditCsv, resultOf } from './auditCsv';
import { SettingRow } from './parts';
import { Skeleton } from '../ui/Skeleton';

const PAGE = 100;
/** The most the server returns at once, used to read everything for the CSV. */
const EXPORT_PAGE = 500;

/**
 * The audit log of one backend (S7): who changed what and when, people and API keys alike, newest first, filtered by
 * who and by action on the server. Show more reads the next 100; Export CSV saves every entry that fits the filters.
 * The server never records passwords, tokens, keys or file contents, and deletes entries after its retention time.
 */
export function TeamAudit({ team, backend }: { team: TeamApi; backend: string }) {
  const api = useApi();
  const [actor, setActor] = useState('');
  const [action, setAction] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const filter = { actor: actor.trim(), action: action.trim() };
  const log = useInfiniteQuery({
    queryKey: ['team', backend, 'audit', filter.actor, filter.action],
    queryFn: ({ pageParam }) => team.audit(backend, { ...filter, limit: PAGE, skip: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const read = pages.reduce((sum, page) => sum + page.entries.length, 0);
      return last.entries.length === 0 || read >= last.total ? undefined : read;
    },
  });
  const rows: AuditEntry[] = log.data?.pages.flatMap((page) => page.entries) ?? [];
  const total = log.data?.pages.at(-1)?.total ?? 0;
  const exportCsv = useMutation({
    mutationFn: async () => {
      let all: AuditEntry[] = [];
      for (;;) {
        const page = await team.audit(backend, { ...filter, limit: EXPORT_PAGE, skip: all.length });
        all = [...all, ...page.entries];
        if (page.entries.length === 0 || all.length >= page.total) break;
      }
      return { where: await api.saveExport(`${backend}-audit`, 'csv', auditCsv(all)), count: all.length };
    },
    onMutate: () => {
      setSaved(null);
    },
    onSuccess: ({ where, count }) => {
      if (where !== null) setSaved(`Saved ${String(count)} ${count === 1 ? 'entry' : 'entries'} to ${where}.`);
    },
  });

  return (
    <SettingRow wide label="Audit log" help="Every change made on this backend: who, when and what, people and API keys alike. Passwords, tokens, keys and file contents are never kept. The server deletes entries after its retention time, 90 days unless set otherwise.">
      <div className="settings-inline">
        <label className="settings-field settings-grow">
          Who
          <input value={actor} placeholder="email or key name" onChange={(event) => { setActor(event.target.value); }} />
        </label>
        <label className="settings-field settings-grow">
          Action
          <input value={action} placeholder="for example /data" onChange={(event) => { setAction(event.target.value); }} />
        </label>
        <button type="button" disabled={rows.length === 0 || exportCsv.isPending} onClick={() => { exportCsv.mutate(); }}>
          Export CSV…
        </button>
      </div>
      <ErrorNote error={log.error ?? (exportCsv.error === null ? null : errorMessage(exportCsv.error))} />
      {saved === null ? null : (
        <p className="settings-note pass" role="status">
          {saved}
        </p>
      )}
      {log.data === undefined ? (
        log.isError ? null : <Skeleton label="Reading the audit log" variant="table" />
      ) : rows.length === 0 ? (
        <p className="settings-note">{filter.actor === '' && filter.action === '' ? 'Nothing recorded yet.' : 'No entries fit these filters.'}</p>
      ) : (
        <>
          <table className="settings-table" aria-label="Audit log">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Who</th>
                <th scope="col">Action</th>
                <th scope="col">Target</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((entry) => (
                <tr key={entry.id}>
                  <td>{new Date(entry.at).toLocaleString()}</td>
                  <td>
                    <div className="settings-person">
                      {entry.actor.label}
                      {entry.actor.kind === 'account' ? null : <span>{actorKind(entry)}</span>}
                    </div>
                  </td>
                  <td>
                    <code>{entry.action}</code>
                  </td>
                  <td>
                    {entry.target}
                    {entry.summary === null ? null : (
                      <details>
                        <summary>Details</summary>
                        <div className="settings-snippet">
                          <pre>{JSON.stringify(entry.summary, null, 2)}</pre>
                        </div>
                      </details>
                    )}
                  </td>
                  <td className={entry.denied || entry.status >= 400 ? 'fail' : undefined}>{resultOf(entry)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="settings-inline">
            <span className="settings-note">
              {rows.length === total ? `${String(total)} ${total === 1 ? 'entry' : 'entries'}` : `The newest ${String(rows.length)} of ${String(total)} entries`}
            </span>
            {log.hasNextPage ? (
              <button type="button" disabled={log.isFetchingNextPage} onClick={() => { void log.fetchNextPage(); }}>
                Show {Math.min(PAGE, total - rows.length)} more
              </button>
            ) : null}
          </div>
        </>
      )}
    </SettingRow>
  );
}
