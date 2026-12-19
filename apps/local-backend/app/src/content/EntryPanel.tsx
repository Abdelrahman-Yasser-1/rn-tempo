import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { ContentConfig, ContentFieldDef, ContentTypeDef, EntryDetail, EntryStatus, EntryVersion } from '../api/types';
import { ConfirmDialog, StatusChip } from '../components';
import { useAdminQuery } from '../hooks/lb';
import { blankLocale, entryBody, entryToForm, fromLocalInput, isBlankLocale, labelOf, missingForPublish, STATUS_WORDS, toLocalInput, FIELD_WORDS, fieldLabel, whenText, type EntryForm } from '../lib/content';
import { errorMessage } from '../lib/errors';
import { Markdown } from '../ui/Markdown';
import { MediaPicker } from '../ui/MediaPicker';
import { MenuButton } from '../ui/controls';
import { ResponseEditor } from '../ui/ResponseEditor';
import { ErrorNote } from '../ui/bits';
import { DIRECTION_WORDS, directionOf, followsDirection, localeName, visibleLocales } from './entries';
import { Skeleton } from '../ui/Skeleton';

type Pending = Readonly<{ kind: 'unpublish' } | { kind: 'delete' } | { kind: 'revert'; version: number }>;

const STATUS_TONE: Record<EntryStatus, { tone: 'ok' | 'info' | 'neutral'; icon: string }> = {
  draft: { tone: 'neutral', icon: '○' },
  published: { tone: 'ok', icon: '●' },
  scheduled: { tone: 'info', icon: '◷' },
};

/** An entry's status as a chip with words and an icon. */
export function EntryStatusChip({ status }: Readonly<{ status: EntryStatus }>) {
  return <StatusChip tone={STATUS_TONE[status].tone} icon={STATUS_TONE[status].icon} text={STATUS_WORDS[status]} />;
}

interface ControlProps {
  backend: string;
  field: ContentFieldDef;
  id: string;
  label: string;
  value: string;
  placeholder: string;
  invalid: boolean;
  problemId: string | undefined;
  locale: string;
  onChange: (value: string) => void;
}

/**
 * The control for one field in one locale. Text fields take the locale's language and direction, so Arabic is
 * typed right to left inside the left-to-right app; numbers, dates, files and JSON stay left to right.
 */
function FieldControl({ backend, field, id, label, value, placeholder, invalid, problemId, locale, onChange }: ControlProps) {
  const text = followsDirection(field) ? { dir: directionOf(locale), lang: locale } : {};
  const common = { id, value, 'aria-invalid': invalid, 'aria-describedby': problemId, ...(field.required === true ? { 'aria-required': true } : {}), ...text };
  switch (field.type) {
    case 'text':
      return <textarea rows={4} placeholder={placeholder} {...common} onChange={(event) => { onChange(event.target.value); }} />;
    case 'richText':
      return (
        <>
          <textarea className={text.dir === 'rtl' ? 'entries-text' : 'entries-mono'} rows={7} placeholder={placeholder} {...common} onChange={(event) => { onChange(event.target.value); }} />
          {value.trim() === '' ? null : <div {...text}><Markdown source={value} label={`Preview of ${label}`} /></div>}
        </>
      );
    case 'list':
      return <textarea rows={4} placeholder={placeholder === '' ? 'One item on each line' : placeholder} {...common} onChange={(event) => { onChange(event.target.value); }} />;
    case 'json':
      return <ResponseEditor label={label} value={value} onChange={onChange} invalid={invalid} height={120} />;
    case 'media':
      return <MediaPicker backend={backend} label={label} value={value} onChange={onChange} />;
    case 'boolean':
      return (
        <select {...common} onChange={(event) => { onChange(event.target.value); }}>
          <option value="">(not set)</option>
          <option value="true">Yes</option>
          <option value="false">No</option>
        </select>
      );
    case 'enum':
      return (
        <select {...common} onChange={(event) => { onChange(event.target.value); }}>
          <option value="">(none)</option>
          {(field.enumValues ?? []).map((item) => <option key={item}>{item}</option>)}
        </select>
      );
    default:
      return (
        <input
          {...common}
          className={field.type === 'string' ? undefined : 'entries-mono'}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          placeholder={field.type === 'date' ? '2026-11-17' : placeholder}
          onChange={(event) => { onChange(event.target.value); }}
        />
      );
  }
}

export interface EntryPanelProps {
  backend: string;
  type: ContentTypeDef;
  config: ContentConfig;
  /** The entry as the engine has it, or `undefined` for a new one. */
  initial: EntryDetail | undefined;
  canWrite: boolean;
  /** Whether the form differs from the saved entry, each time that changes. */
  onDirty: (dirty: boolean) => void;
  /** After any change the engine took: the entry as it now is (a new entry gets its id here). */
  onSaved: (entry: EntryDetail) => void;
  onDeleted: () => void;
  onClose: () => void;
}

/**
 * The entry editor beside the entries (Night Yard D1, D7): a tab per locale with a control for every field type,
 * right to left for a right-to-left locale, then draft, publish, schedule and the kept versions. Viewers read it.
 */
export function EntryPanel({ backend, type, config, initial, canWrite, onDirty, onSaved, onDeleted, onClose }: EntryPanelProps) {
  const api = useApi();
  const base = useId();
  const locales = type.localized === true ? config.locales : [config.defaultLocale];
  const [saved, setSaved] = useState<EntryDetail | undefined>(initial);
  const [form, setForm] = useState<EntryForm>(() => entryToForm(type, locales, initial?.values ?? {}));
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [locale, setLocale] = useState(config.defaultLocale);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [scheduleAt, setScheduleAt] = useState(toLocalInput(initial?.status === 'scheduled' ? initial.publishAt : null));
  const [pending, setPending] = useState<Pending | null>(null);
  const versions = useAdminQuery<{ items: EntryVersion[] }>(backend, `/content/entries/${String(saved?.id ?? 0)}/versions`, { enabled: saved !== undefined });
  const tabs = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);

  const baseline = JSON.stringify([entryToForm(type, locales, saved?.values ?? {}), saved?.slug ?? '']);
  const isNew = saved === undefined;
  const changed = JSON.stringify([form, slug.trim()]) !== baseline;
  const typed = !(Object.values(form).every(isBlankLocale) && slug.trim() === '');
  const dirty = isNew ? typed : changed;
  const status = saved?.status ?? 'draft';

  const report = useRef(onDirty);
  useEffect(() => { report.current = onDirty; });
  useEffect(() => { report.current(dirty); }, [dirty]);
  useEffect(() => {
    if (isNew && canWrite) body.current?.querySelector<HTMLElement>('.entries-panel input, .entries-panel textarea, .entries-panel select')?.focus();
  }, [isNew, canWrite]);

  const apply = (detail: EntryDetail) => {
    setSaved(detail);
    setForm(entryToForm(type, locales, detail.values));
    setSlug(detail.slug ?? '');
    setScheduleAt(toLocalInput(detail.status === 'scheduled' ? detail.publishAt : null));
  };

  /** Saves the form (a new entry is created). Returns the saved entry, or `null` when the form has problems. */
  const persist = async (): Promise<EntryDetail | null> => {
    const result = entryBody(type, locales, form, slug, saved);
    setProblems(result.problems);
    if (Object.keys(result.problems).length > 0) {
      const first = Object.keys(result.problems)[0]?.split('.')[0];
      if (first !== undefined && first !== locale) setLocale(first);
      setError('Fix the highlighted fields first.');
      return null;
    }
    if (saved === undefined) return adminSend<EntryDetail>(api, backend, 'POST', '/content/entries', { type: type.name, ...result.body });
    if (!changed) return saved;
    return adminSend<EntryDetail>(api, backend, 'PUT', `/content/entries/${String(saved.id)}`, result.body);
  };

  const act = async (work: () => Promise<EntryDetail | null>, message: string) => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const detail = await work();
      if (detail !== null) {
        apply(detail);
        setNote(message);
        onSaved(detail);
      }
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const post = (action: string, payload?: unknown) => async (): Promise<EntryDetail | null> => {
    const detail = await persist();
    return detail === null ? null : adminSend<EntryDetail>(api, backend, 'POST', `/content/entries/${String(detail.id)}/${action}`, payload ?? {});
  };
  const missingText = (verb: string): string | null => {
    const missing = missingForPublish(type, form, config.defaultLocale);
    return missing.length === 0 ? null : `Fill in ${missing.join(', ')} (${config.defaultLocale}) before ${verb}.`;
  };

  const saveDraft = () => act(persist, status === 'published' ? 'Changes saved. The public API has them now.' : 'Draft saved.');
  const publish = async () => {
    const missing = missingText('publishing');
    if (missing !== null) { setError(missing); setLocale(config.defaultLocale); return; }
    await act(post('publish'), 'Published. It is now in the public API.');
  };
  const schedule = async () => {
    const at = fromLocalInput(scheduleAt);
    if (at === null) { setError('Pick the date and time to publish.'); return; }
    const missing = missingText('scheduling');
    if (missing !== null) { setError(missing); setLocale(config.defaultLocale); return; }
    await act(post('schedule', { publishAt: at }), `Scheduled for ${whenText(at)}.`);
  };
  const confirmPending = () => {
    if (pending === null || saved === undefined) return;
    const done = pending;
    setPending(null);
    const path = `/content/entries/${String(saved.id)}`;
    if (done.kind === 'unpublish') void act(() => adminSend<EntryDetail>(api, backend, 'POST', `${path}/unpublish`, {}), status === 'scheduled' ? 'The schedule is cancelled. It is a draft again.' : 'Unpublished. It is hidden from the public API.');
    else if (done.kind === 'revert') void act(() => adminSend<EntryDetail>(api, backend, 'POST', `${path}/revert`, { version: done.version }), `Reverted to version ${String(done.version)}.`);
    else {
      setBusy(true);
      setError(null);
      adminSend(api, backend, 'DELETE', path)
        .then(onDeleted)
        .catch((failure: unknown) => {
          setError(errorMessage(failure));
          setBusy(false);
        });
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target instanceof Element && event.target.closest('[role="dialog"], [role="alertdialog"]') !== null) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      if (canWrite && !busy) void saveDraft();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const index = shown.indexOf(locale);
    const next = shown[(index + step + shown.length) % shown.length] ?? locale;
    setLocale(next);
    tabs.current?.querySelector<HTMLElement>(`[data-locale="${next}"]`)?.focus();
  };
  const setValue = (field: string, value: string) => {
    setForm((now) => ({ ...now, [locale]: { ...(now[locale] ?? blankLocale(type)), [field]: value } }));
    const key = `${locale}.${field}`;
    if (problems[key] !== undefined) setProblems((now) => Object.fromEntries(Object.entries(now).filter(([name]) => name !== key)));
  };

  const { shown, more } = visibleLocales(locales, locale);
  const active = form[locale] ?? blankLocale(type);
  const fallback = form[config.defaultLocale] ?? blankLocale(type);
  const latest = versions.data?.items[0]?.version;
  const title = labelOf(type);
  const publishAt = saved?.publishAt ?? null;
  const direction = directionOf(locale);
  const heading = isNew ? `New ${title} entry` : `${title} entry ${String(saved.id)}`;

  return (
    <aside className="content-record entries-editor" aria-label={heading} onKeyDown={onKeyDown}>
      <div className="content-record-head">
        {/* On the narrow sheet a labelled Back stands in for the ✕ (UX-12). */}
        <button type="button" className="ghost content-back" aria-label="Back to the entries" onClick={onClose}>‹ Back</button>
        <h3 dir="auto">{isNew ? `New ${title} entry` : entryTitle(saved, type, config.defaultLocale)}</h3>
        <span className="grow" />
        <button type="button" className="ghost content-icon content-close" aria-label={isNew ? 'Close the new entry' : `Close entry ${String(saved.id)}`} aria-keyshortcuts="Escape" onClick={onClose}>✕</button>
      </div>
      <div ref={body} className="content-record-body">
        <div className="entries-status">
          <EntryStatusChip status={status} />
          {status === 'published' && publishAt !== null ? <span className="muted">Live since <time dateTime={publishAt}>{whenText(publishAt)}</time></span> : null}
          {status === 'scheduled' && publishAt !== null ? <span className="muted">Goes live <time dateTime={publishAt}>{whenText(publishAt)}</time></span> : null}
          {isNew ? <span className="muted">Not saved yet</span> : changed ? <span className="warning">Unsaved changes</span> : null}
        </div>
        {canWrite ? null : <p className="muted content-record-note">You can read this entry. Editors and owners can change it.</p>}
        <fieldset className="entries-fields" disabled={!canWrite}>
          <legend className="sr-only">{`Fields of ${heading}`}</legend>
          <div className="content-record-field">
            <label className="content-record-label" htmlFor={`${base}-slug`}>Slug · a readable address, optional</label>
            <input id={`${base}-slug`} className="entries-mono" value={slug} placeholder="whats-new" onChange={(event) => { setSlug(event.target.value); }} />
          </div>
          {type.localized === true ? (
            <div className="entries-locale-bar">
              <div ref={tabs} className="entries-locales" role="tablist" aria-label="Languages" onKeyDown={onTabKey}>
                {shown.map((code) => {
                  const blank = isBlankLocale(form[code]);
                  return (
                    <button
                      key={code}
                      type="button"
                      role="tab"
                      data-locale={code}
                      id={`${base}-tab-${code}`}
                      aria-controls={`${base}-panel`}
                      aria-selected={locale === code}
                      tabIndex={locale === code ? 0 : -1}
                      className={blank ? 'missing' : undefined}
                      onClick={() => { setLocale(code); }}
                    >
                      {code}
                      {code === config.defaultLocale ? ' (default)' : ''}
                      {blank ? ' (missing)' : ''}
                    </button>
                  );
                })}
              </div>
              {more.length === 0 ? null : (
                <MenuButton
                  label="More languages"
                  items={more.map((code) => ({ id: code, label: `${code}${code === config.defaultLocale ? ' (default)' : ''}${isBlankLocale(form[code]) ? ' (missing)' : ''}` }))}
                  onSelect={setLocale}
                >
                  {`More (${String(more.length)})`}
                </MenuButton>
              )}
            </div>
          ) : null}
          <div id={`${base}-panel`} className="entries-panel" {...(type.localized === true ? { role: 'tabpanel', 'aria-labelledby': `${base}-tab-${locale}` } : {})}>
            <p className="muted entries-dir">{`${localeName(locale)} · ${DIRECTION_WORDS[direction]}${type.localized === true ? '' : ' · this type is not translated'}`}</p>
            {type.fields.length === 0 ? <p className="muted">This type has no fields yet. Add them in Fields and locales.</p> : null}
            {type.fields.map((field) => {
              const name = labelOf(field);
              const id = `${base}-${locale}-${field.name}`;
              const problem = problems[`${locale}.${field.name}`];
              const problemId = problem === undefined ? undefined : `${id}-problem`;
              const label = fieldLabel(name, FIELD_WORDS[field.type]);
              const mark = field.required === true ? <span aria-hidden="true"> *</span> : null;
              const hint = locale !== config.defaultLocale && type.localized === true && field.type !== 'media' && field.type !== 'json' ? (fallback[field.name] ?? '') : '';
              const grouped = field.type === 'media' || field.type === 'json';
              return (
                <div key={`${locale}-${field.name}`} className="content-record-field">
                  {grouped ? <span className="content-record-label">{label}{mark}</span> : <label className="content-record-label" htmlFor={id}>{label}{mark}</label>}
                  <FieldControl backend={backend} field={field} id={id} label={grouped ? label : name} value={active[field.name] ?? ''} placeholder={hint} invalid={problem !== undefined} problemId={problemId} locale={locale} onChange={(value) => { setValue(field.name, value); }} />
                  {problem === undefined ? null : <span id={problemId} className="error content-record-problem">{problem}</span>}
                </div>
              );
            })}
          </div>
        </fieldset>
        {note === null ? null : <p className="ok content-record-note" role="status">{note}</p>}
        <ErrorNote error={error} />
        {canWrite && status !== 'published' ? (
          <div className="entries-schedule">
            <label className="content-record-label" htmlFor={`${base}-at`}>Publish at</label>
            <div className="entries-row">
              <input id={`${base}-at`} type="datetime-local" value={scheduleAt} onChange={(event) => { setScheduleAt(event.target.value); }} />
              <button type="button" disabled={busy} onClick={() => void schedule()}>Schedule</button>
            </div>
          </div>
        ) : null}
        {status === 'published' && canWrite ? <p className="muted content-record-note">This entry is live: saving changes updates the public API at once.</p> : null}
        {saved === undefined ? null : (
          <section className="entries-versions" aria-label="Versions">
            <h4 className="content-record-label">{`Versions · the last ${String(config.versionsKept)} are kept`}</h4>
            {versions.data === undefined ? (
              <Skeleton label="Reading the versions" />
            ) : (
              <ul>
                {versions.data.items.map((item) => (
                  <li key={item.version}>
                    <span>
                      {`Version ${String(item.version)} · ${item.reason === 'create' ? 'created' : item.reason === 'revert' ? 'reverted' : 'saved'} · `}
                      <time dateTime={item.savedAt}>{whenText(item.savedAt)}</time>
                    </span>
                    {item.version === latest ? (
                      <span className="muted">current</span>
                    ) : canWrite ? (
                      <button type="button" className="ghost" aria-label={`Revert to version ${String(item.version)}`} disabled={busy} onClick={() => { setPending({ kind: 'revert', version: item.version }); }}>Revert</button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
      {canWrite ? (
        <div className="content-record-foot entries-foot">
          <button type="button" className="primary" aria-keyshortcuts="Meta+S" disabled={busy} onClick={() => void saveDraft()}>{status === 'published' ? 'Save changes' : 'Save draft'}</button>
          {status === 'published' ? (
            <button type="button" disabled={busy} onClick={() => { setPending({ kind: 'unpublish' }); }}>Unpublish</button>
          ) : (
            <button type="button" disabled={busy} onClick={() => void publish()}>{status === 'scheduled' ? 'Publish now' : 'Publish'}</button>
          )}
          {status === 'scheduled' ? <button type="button" disabled={busy} onClick={() => { setPending({ kind: 'unpublish' }); }}>Cancel schedule</button> : null}
          {isNew ? null : <button type="button" className="ghost bad" disabled={busy} onClick={() => { setPending({ kind: 'delete' }); }}>Delete entry</button>}
        </div>
      ) : null}

      <ConfirmDialog
        open={pending?.kind === 'unpublish'}
        title={status === 'scheduled' ? 'Cancel the schedule?' : 'Unpublish this entry?'}
        description={status === 'scheduled' ? 'The entry goes back to a draft and is not published at the set time.' : 'The entry disappears from the public API at once. Its content is kept as a draft.'}
        confirmLabel={status === 'scheduled' ? 'Cancel schedule' : 'Unpublish'}
        cancelLabel="Keep it"
        danger
        onCancel={() => { setPending(null); }}
        onConfirm={confirmPending}
      />
      <ConfirmDialog
        open={pending?.kind === 'revert'}
        title={pending?.kind === 'revert' ? `Revert to version ${String(pending.version)}?` : ''}
        description={`The texts and the slug of that version replace the current ones. The current content stays in the version list, and the status does not change.${changed ? ' Your unsaved changes are lost.' : ''}`}
        confirmLabel="Revert"
        cancelLabel="Cancel"
        onCancel={() => { setPending(null); }}
        onConfirm={confirmPending}
      />
      <ConfirmDialog
        open={pending?.kind === 'delete'}
        title="Delete this entry?"
        description="The entry, its translations and its versions are deleted for good. If it is published it disappears from the public API."
        confirmLabel="Delete entry"
        cancelLabel="Cancel"
        danger
        onCancel={() => { setPending(null); }}
        onConfirm={confirmPending}
      />
    </aside>
  );
}

/** The editor's title: the entry's first text in its default language, then its slug, then its number (UX-12). */
function entryTitle(entry: EntryDetail, type: ContentTypeDef, locale: string): string {
  const values = entry.values[locale] ?? {};
  for (const field of type.fields) {
    const value = values[field.name];
    if ((field.type === 'string' || field.type === 'text') && typeof value === 'string' && value.trim() !== '') return value;
  }
  return entry.slug ?? `Entry ${String(entry.id)}`;
}

/** Loads an entry, then shows its editor; `entryId` `null` is a new entry. */
export function EntryLoader(props: Omit<EntryPanelProps, 'initial'> & { entryId: number | null }) {
  const { entryId, ...rest } = props;
  const loaded = useAdminQuery<EntryDetail>(rest.backend, `/content/entries/${String(entryId ?? 0)}`, { enabled: entryId !== null });
  if (entryId !== null && loaded.data === undefined) {
    return (
      <aside className="content-record entries-editor" aria-label={`Entry ${String(entryId)}`}>
        <div className="content-record-head">
          <button type="button" className="ghost content-back" aria-label="Back to the entries" onClick={rest.onClose}>‹ Back</button>
          <h3>{`Entry ${String(entryId)}`}</h3>
          <span className="grow" />
          <button type="button" className="ghost content-icon content-close" aria-label={`Close entry ${String(entryId)}`} onClick={rest.onClose}>✕</button>
        </div>
        <div className="content-record-body">{loaded.isError ? <ErrorNote error={loaded.error} /> : <Skeleton label="Reading the entry" />}</div>
      </aside>
    );
  }
  return <EntryPanel {...rest} initial={loaded.data} />;
}
