import { useRef, useState } from 'react';

import { adminGet, adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { ContentConfig, ContentTypeDef, Definition, EntryPage } from '../api/types';
import { ConfirmDialog } from '../components';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { Write } from '../hooks/team';
import { useLossFlow } from '../hooks/useLossFlow';
import { labelOf, whenText } from '../lib/content';
import { LossDialog } from '../ui/LossDialog';
import { ErrorNote } from '../ui/bits';
import { DIRECTION_WORDS, directionOf, fieldTypeText, localeName, localeProblem, nextScheduled, withLocales } from './entries';

type LocaleChange = Readonly<{ locales: readonly string[]; defaultLocale: string; done: string }>;

/**
 * D7: one content type's fields (type, translated, required), the backend's locales with their direction and the
 * default, and how publishing works for it. Locales are shared by every type, as the engine keeps them.
 */
export function ContentTypeView({ backend, type, config, canWrite, onEditType }: Readonly<{ backend: string; type: ContentTypeDef; config: ContentConfig; canWrite: boolean; onEditType: () => void }>) {
  const api = useApi();
  const refresh = useRefresh(backend);
  const scheduled = useAdminQuery<EntryPage>(backend, `/content/entries?type=${encodeURIComponent(type.name)}&status=scheduled&limit=200`);
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const change = useRef<LocaleChange | null>(null);

  const flow = useLossFlow(
    async (confirm) => {
      const wanted = change.current;
      if (wanted === null) return;
      const definition = await adminGet<Definition>(api, backend, '/definition');
      await adminSend(api, backend, 'PUT', `/definition${confirm ? '?confirm=true' : ''}`, withLocales(definition, wanted.locales, wanted.defaultLocale));
    },
    () => {
      setNote(change.current?.done ?? null);
      change.current = null;
      setAdding(false);
      setCode('');
      void refresh();
    },
  );
  /** Saves new locales through the definition; removing one that holds text asks again with the engine's list. */
  const run = (next: LocaleChange) => {
    change.current = next;
    setNote(null);
    setProblem(null);
    void flow.start();
  };

  const addLocale = () => {
    const value = code.trim();
    const wrong = localeProblem(value, config.locales);
    if (wrong !== null) { setProblem(wrong); return; }
    run({ locales: [...config.locales, value], defaultLocale: config.defaultLocale, done: `Added ${value}. Localized types can be written in it now.` });
  };
  const next = nextScheduled(scheduled.data?.items ?? []);

  return (
    <div className="entries-type">
      <section className="entries-type-col" aria-labelledby="entries-fields-title">
        <div className="entries-type-head">
          <h3 className="users-label" id="entries-fields-title">Fields</h3>
          <Write><button type="button" className="ghost" onClick={onEditType}>Edit fields</button></Write>
        </div>
        {type.fields.length === 0 ? (
          <p className="content-empty">{`${labelOf(type)} has no fields yet.${canWrite ? ' Choose Edit fields to add the first one.' : ''}`}</p>
        ) : (
          <table className="users-table" aria-labelledby="entries-fields-title">
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Type</th>
                <th scope="col">Translated</th>
                <th scope="col">Required</th>
              </tr>
            </thead>
            <tbody>
              {type.fields.map((field) => (
                <tr key={field.name}>
                  <td className="k">{field.name}{field.label !== undefined && field.label !== '' && field.label !== field.name ? <span className="muted">{` · ${field.label}`}</span> : null}</td>
                  <td className="v">{fieldTypeText(field)}</td>
                  <td>{type.localized === true ? 'Yes' : 'No'}</td>
                  <td>{field.required === true ? 'Yes, to publish' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="muted entries-type-note">
          {type.localized === true
            ? `Every field of ${labelOf(type)} is written once per locale. A locale left empty falls back to ${config.defaultLocale} in the public API.`
            : `${labelOf(type)} is not translated: its entries are written in ${config.defaultLocale} only. Edit fields turns translation on.`}
        </p>
      </section>
      <div className="entries-type-col">
        <section aria-labelledby="entries-locales-title">
          <h3 className="users-label" id="entries-locales-title">Locales</h3>
          <ul className="entries-locale-list" aria-labelledby="entries-locales-title">
            {config.locales.map((locale) => {
              const direction = directionOf(locale);
              const isDefault = locale === config.defaultLocale;
              return (
                <li key={locale}>
                  <span className="content-chip">{locale}</span>
                  <span className="entries-locale-name" lang={locale} dir={direction}>{localeName(locale)}</span>
                  <span className="muted">{DIRECTION_WORDS[direction]}</span>
                  <span className="entries-locale-acts">
                    {isDefault ? <span className="content-chip entries-default">default</span> : null}
                    {isDefault ? null : (
                      <Write>
                        <button type="button" className="ghost" aria-label={`Make ${locale} the default`} disabled={flow.busy} onClick={() => { run({ locales: config.locales, defaultLocale: locale, done: `${locale} is the default now. A missing translation falls back to it.` }); }}>Make default</button>
                      </Write>
                    )}
                    {isDefault ? null : (
                      <Write>
                        <button type="button" className="ghost bad" aria-label={`Remove ${locale}`} disabled={flow.busy} onClick={() => { setRemoving(locale); }}>Remove</button>
                      </Write>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {adding ? (
            <form className="entries-row" onSubmit={(event) => { event.preventDefault(); addLocale(); }}>
              <label className="grow">
                <span className="sr-only">Locale code</span>
                <input value={code} placeholder="fr or pt-BR" aria-invalid={problem !== null} onChange={(event) => { setCode(event.target.value); setProblem(null); }} />
              </label>
              <button type="submit" className="primary" disabled={flow.busy}>Add</button>
              <button type="button" className="ghost" onClick={() => { setAdding(false); setCode(''); setProblem(null); }}>Cancel</button>
            </form>
          ) : (
            <Write><button type="button" className="entries-add-locale" onClick={() => { setAdding(true); setNote(null); }}>+ Add locale</button></Write>
          )}
          {problem === null ? null : <p className="error" role="alert">{problem}</p>}
          {note === null ? null : <p className="ok" role="status">{note}</p>}
          <ErrorNote error={flow.error} />
          <p className="muted entries-type-note">Locales are shared by every content type in this backend. Text in a right-to-left locale is edited right to left.</p>
        </section>
        <section aria-labelledby="entries-publishing-title">
          <h3 className="users-label" id="entries-publishing-title">Publishing</h3>
          <dl className="entries-publishing">
            <dt>Drafts and publish</dt>
            <dd>{`A new entry is a draft. Publish puts it in the public API at ${config.mount}; Unpublish takes it out again.`}</dd>
            <dt>Scheduled publishing</dt>
            <dd>{scheduled.data === undefined ? 'Reading the schedule…' : next === null ? 'Nothing is scheduled.' : `Next: ${whenText(next.publishAt)}, ${next.title ?? next.slug ?? `entry ${String(next.id)}`}`}</dd>
            <dt>Versions</dt>
            <dd>{`The last ${String(config.versionsKept)} versions of each entry are kept, and any of them can be put back.`}</dd>
          </dl>
        </section>
      </div>
      <ConfirmDialog
        open={removing !== null}
        title={`Remove the locale ${removing ?? ''}?`}
        description={`Every content type stops offering ${removing ?? ''}, and what was written in it is deleted.`}
        confirmLabel="Remove locale"
        cancelLabel="Cancel"
        danger
        onCancel={() => { setRemoving(null); }}
        onConfirm={() => {
          if (removing === null) return;
          const locale = removing;
          setRemoving(null);
          run({ locales: config.locales.filter((item) => item !== locale), defaultLocale: config.defaultLocale, done: `Removed ${locale}.` });
        }}
      />
      {flow.lost === null ? null : (
        <LossDialog message={flow.lost.message} items={flow.lost.items} busy={flow.busy} onConfirm={() => void flow.confirm()} onCancel={() => { flow.cancel(); change.current = null; }} />
      )}
    </div>
  );
}
