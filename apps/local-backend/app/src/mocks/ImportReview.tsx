import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { ChangeChoice, ImportApplied, ImportChoices, ImportDiffEntry, ImportFormat, ImportPreview, ImportSource } from '../api/types';
import { countChoices, defaultChoices, setAll } from '../lib/importChoices';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';

export const FORMAT_LABELS: Record<ImportFormat, string> = {
  'openapi-3.0': 'OpenAPI 3.0',
  'openapi-3.1': 'OpenAPI 3.1',
  'swagger-2.0': 'Swagger 2.0',
  'postman-2.0': 'Postman collection v2.0',
  'postman-2.1': 'Postman collection v2.1',
  mockoon: 'Mockoon environment',
  'insomnia-4': 'Insomnia export v4',
  'insomnia-5': 'Insomnia collection v5',
  bruno: 'Bruno collection',
  har: 'HAR file',
  curl: 'cURL commands',
};
const CHOICE_LABELS: Record<ChangeChoice, string> = { 'take-new': 'Take the new one', 'keep-mine': 'Keep mine', merge: 'Merge' };

/** What the engine's import routes take for a source: the text with its name, or an address. */
export const importBody = (source: ImportSource): Record<string, unknown> =>
  source.kind === 'file' ? { text: source.text, name: source.name } : { url: source.url };

const routes = (count: number): string => `${String(count)} ${count === 1 ? 'route' : 'routes'}`;

function RouteCell({ entry, children }: { entry: ImportDiffEntry; children?: ReactNode }) {
  return (
    <td>
      <span className={`mocks-method ${entry.method.toLowerCase()}`}>{entry.method}</span> <span className="mocks-mono">{entry.path}</span>
      {entry.summary === undefined ? null : <span className="mocks-muted"> {entry.summary}</span>}
      {children}
    </td>
  );
}

function Section({ label, title, actions, children }: { label: string; title: string; actions: ReactNode; children: ReactNode }) {
  return (
    <section className="mocks-import-section" aria-label={label}>
      <div className="mocks-row-line">
        <h4 className="mocks-label">{title}</h4>
        <span className="mocks-import-actions">{actions}</span>
      </div>
      {children}
    </section>
  );
}

export interface ImportReviewProps {
  backend: string;
  source: ImportSource;
  preview: ImportPreview;
  /** Back to choosing the source. */
  onBack: () => void;
  onCancel: () => void;
  onDone: (result: ImportApplied) => void;
}

/**
 * The preview of an import (E6): what it would add, change and delete, chosen per route, before anything is written.
 * Changed routes take the new one, keep yours or merge; nothing is deleted unless ticked.
 */
export function ImportReview({ backend, source, preview, onBack, onCancel, onDone }: ImportReviewProps) {
  const api = useApi();
  const [choices, setChoices] = useState<ImportChoices>(() => defaultChoices(preview.diff));
  const applying = useMutation({
    mutationFn: () => adminSend<ImportApplied>(api, backend, 'POST', '/import/apply', { ...importBody(source), choices, expectHash: preview.hash }),
    onSuccess: onDone,
  });
  const { diff } = preview;
  const totals = countChoices(choices);
  const set = (patch: Partial<ImportChoices>): void => {
    setChoices({ ...choices, ...patch });
  };
  const ghost = (label: string, onClick: () => void) => (
    <button type="button" className="mocks-link" onClick={onClick}>
      {label}
    </button>
  );

  return (
    <div className="mocks-import-review">
      <p>
        <strong>{routes(preview.total)}</strong> from <span className="mocks-mono">{preview.source}</span> ({FORMAT_LABELS[preview.format]})
      </p>
      <table className="mocks-table" aria-label="Routes per tag">
        <thead>
          <tr>
            <th scope="col">Tag</th>
            <th scope="col">Routes</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(preview.byTag).map(([tag, count]) => (
            <tr key={tag}>
              <td>{tag}</td>
              <td className="v">{count}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {preview.warnings.length === 0 ? null : (
        <details open className="mocks-import-warnings">
          <summary>
            {preview.warnings.length} warning{preview.warnings.length === 1 ? '' : 's'}
          </summary>
          <ul aria-label="Warnings">
            {preview.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </details>
      )}

      {diff.added.length === 0 ? null : (
        <Section
          label="New routes"
          title={`${preview.firstImport ? 'Routes to add' : 'New in the file'} · ${String(diff.added.length)}`}
          actions={
            <>
              {ghost('Select all', () => { set({ add: setAll(choices.add, true) }); })}
              {ghost('Select none', () => { set({ add: setAll(choices.add, false) }); })}
            </>
          }
        >
          <table className="mocks-table">
            <tbody>
              {diff.added.map((entry) => (
                <tr key={entry.id}>
                  <td className="mocks-import-tick">
                    <input
                      type="checkbox"
                      checked={choices.add[entry.id] ?? true}
                      aria-label={`Add ${entry.method} ${entry.path}`}
                      onChange={(event) => { set({ add: { ...choices.add, [entry.id]: event.target.checked } }); }}
                    />
                  </td>
                  <RouteCell entry={entry} />
                  <td>
                    <span className={`mocks-status ${choices.add[entry.id] === false ? 'warn' : 'ok'}`}>{choices.add[entry.id] === false ? 'Skip' : 'Add'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {diff.changed.length === 0 ? null : (
        <Section
          label="Changed routes"
          title={`Changed in the file · ${String(diff.changed.length)}`}
          actions={(['take-new', 'keep-mine', 'merge'] as const).map((choice) => (
            <span key={choice}>{ghost(`${CHOICE_LABELS[choice]} for all`, () => { set({ change: setAll(choices.change, choice) }); })}</span>
          ))}
        >
          <table className="mocks-table">
            <tbody>
              {diff.changed.map((entry) => (
                <tr key={entry.id}>
                  <RouteCell entry={entry}>
                    {entry.customized === true ? <span className="mocks-badge">you edited it</span> : null}
                    {(entry.changes ?? []).length === 0 ? null : (
                      <ul className="mocks-import-changes">
                        {(entry.changes ?? []).map((change) => (
                          <li key={change}>{change}</li>
                        ))}
                      </ul>
                    )}
                  </RouteCell>
                  <td className="mocks-import-choice">
                    <select
                      aria-label={`What to do with ${entry.method} ${entry.path}`}
                      value={choices.change[entry.id] ?? 'keep-mine'}
                      onChange={(event) => { set({ change: { ...choices.change, [entry.id]: event.target.value as ChangeChoice } }); }}
                    >
                      {(Object.keys(CHOICE_LABELS) as ChangeChoice[]).map((choice) => (
                        <option key={choice} value={choice}>
                          {CHOICE_LABELS[choice]}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mocks-muted">Merge adds new scenarios and updates the schemas, and keeps your response bodies, statuses, headers and delays.</p>
        </Section>
      )}

      {diff.removed.length === 0 ? null : (
        <Section
          label="Routes not in the file any more"
          title={`Not in the file any more · ${String(diff.removed.length)}`}
          actions={
            <>
              {ghost('Delete all', () => { set({ remove: setAll(choices.remove, true) }); })}
              {ghost('Keep all', () => { set({ remove: setAll(choices.remove, false) }); })}
            </>
          }
        >
          <table className="mocks-table">
            <tbody>
              {diff.removed.map((entry) => (
                <tr key={entry.id}>
                  <td className="mocks-import-tick">
                    <input
                      type="checkbox"
                      checked={choices.remove[entry.id] ?? false}
                      aria-label={`Delete ${entry.method} ${entry.path}`}
                      onChange={(event) => { set({ remove: { ...choices.remove, [entry.id]: event.target.checked } }); }}
                    />
                  </td>
                  <RouteCell entry={entry}>{entry.customized === true ? <span className="mocks-badge">you edited it</span> : null}</RouteCell>
                  <td>
                    <span className={`mocks-status ${choices.remove[entry.id] === true ? 'bad' : 'ok'}`}>{choices.remove[entry.id] === true ? 'Delete' : 'Keep'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {diff.skipped.length === 0 ? null : (
        <p className="mocks-muted">
          Left out because another route already handles it: {diff.skipped.map((entry) => `${entry.method} ${entry.path}`).join(', ')}.
        </p>
      )}
      {diff.unchanged.length === 0 ? null : <p className="mocks-muted">{diff.unchanged.length === 1 ? '1 route is' : `${String(diff.unchanged.length)} routes are`} the same as before.</p>}
      <ErrorNote error={applying.error === null ? null : errorMessage(applying.error)} />
      <div className="mocks-form-foot">
        <button type="button" onClick={onBack}>
          Back
        </button>
        <span className="mocks-form-buttons">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={applying.isPending} onClick={() => { applying.mutate(); }}>
            Apply ({totals.added} added, {totals.changed} changed, {totals.removed} deleted)
          </button>
        </span>
      </div>
    </div>
  );
}
