import { useState } from 'react';

import { KeyValueTable, type KeyValueLabels, type KeyValueRow } from '../components/KeyValueTable';
import { JsonEditor } from '../ui/JsonEditor';

import type { Problems, SettingsForm } from './draft';
import { SettingRow, Switch } from './parts';
import { emptyHeaderRow, newTemplate, type ErrorFormat, type ResponsesForm, type TemplateForm } from './responses';

type Update = (change: (form: SettingsForm) => SettingsForm) => void;

const headerLabels = (what: string): KeyValueLabels => ({
  table: what,
  enabled: 'On',
  key: 'Name',
  value: 'Value',
  description: 'Note',
  add: '+ Add header',
  rowMenu: `${what} actions`,
  delete: 'Remove',
  bulk: 'Bulk edit',
  bulkInput: `${what}, one per line as name: value`,
});

const FORMAT_LABELS: Record<ErrorFormat, string> = {
  problem: 'Problem details (application/problem+json)',
  dummyjson: 'dummyjson style: { "message": "..." }',
  custom: 'Custom template',
};

function Problem({ text }: { text: string | undefined }) {
  return text === undefined ? null : <p className="settings-problem">{text}</p>;
}

/** One response template: its status, body and headers, and Delete (the save bar's Discard brings it back). */
function TemplateBlock({ item, onChange, onDelete }: { item: TemplateForm; onChange: (item: TemplateForm) => void; onDelete: () => void }) {
  return (
    <div className="settings-subform" role="group" aria-label={`Template ${item.name}`}>
      <div className="settings-inline">
        <strong className="settings-key settings-grow">{item.name}</strong>
        <label className="settings-inline">
          <span className="settings-unit">Status</span>
          <input className="settings-number" inputMode="numeric" aria-label={`Status of ${item.name}`} placeholder="200" value={item.status} onChange={(event) => { onChange({ ...item, status: event.target.value }); }} />
        </label>
        <button type="button" className="ghost" aria-label={`Delete template ${item.name}`} onClick={onDelete}>
          Delete
        </button>
      </div>
      <JsonEditor label={`Body of ${item.name}`} value={item.body} onChange={(body) => { onChange({ ...item, body }); }} saved={item.saved === '' ? undefined : item.saved} height={140} />
      <KeyValueTable compact rows={item.headers} onChange={(headers: readonly KeyValueRow[]) => { onChange({ ...item, headers: [...headers] }); }} createRow={emptyHeaderRow} labels={headerLabels(`Headers of ${item.name}`)} />
    </div>
  );
}

/**
 * Responses: the defaults every endpoint gets, which an endpoint can replace with its own in Mocks. The success wrapper,
 * the error format, the common headers and the response templates go to the page's draft, and the save bar writes them
 * with `PUT /settings/responses`; they apply to the next request.
 */
export function ResponsesSection({ form, saved, problems, update }: { form: SettingsForm; saved: ResponsesForm; problems: Problems; update: Update }) {
  const value = form.responses;
  const set = (change: (current: ResponsesForm) => ResponsesForm) => {
    update((f) => ({ ...f, responses: change(f.responses) }));
  };
  const [name, setName] = useState('');
  const [nameProblem, setNameProblem] = useState<string | null>(null);
  const add = () => {
    const made = newTemplate(name, value);
    if (!made.ok) {
      setNameProblem(made.problem);
      return;
    }
    setNameProblem(null);
    setName('');
    set((r) => ({ ...r, templates: [...r.templates, made.template] }));
  };

  return (
    <>
      <SettingRow label="Wrap every success response" htmlFor="settings-wrap" help={'The string "{{body}}" (the whole string) is replaced by the endpoint\'s body, so {"data": "{{body}}"} keeps arrays and objects as they are. Errors are not wrapped.'}>
        <Switch id="settings-wrap" checked={value.wrapOn} onChange={(wrapOn) => { set((r) => ({ ...r, wrapOn })); }} />
        {value.wrapOn ? <JsonEditor label="Success wrapper" value={value.wrapper} onChange={(wrapper) => { set((r) => ({ ...r, wrapper })); }} saved={saved.wrapOn ? saved.wrapper : undefined} height={150} invalid={problems.wrapper !== undefined} /> : null}
        <Problem text={problems.wrapper} />
      </SettingRow>
      <SettingRow label="Error format" htmlFor="settings-error-format" help="The shape of the errors the engine makes: validation (400), sign-in (401), not found (404), wrong method (405) and rate limits (429).">
        <select id="settings-error-format" value={value.format} aria-describedby="settings-error-format-help" onChange={(event) => { set((r) => ({ ...r, format: event.target.value as ErrorFormat })); }}>
          {(Object.keys(FORMAT_LABELS) as ErrorFormat[]).map((format) => (
            <option key={format} value={format}>
              {FORMAT_LABELS[format]}
            </option>
          ))}
        </select>
        {value.format === 'custom' ? (
          <>
            <JsonEditor label="Error template" value={value.errorTemplate} onChange={(errorTemplate) => { set((r) => ({ ...r, errorTemplate })); }} saved={saved.format === 'custom' ? saved.errorTemplate : undefined} height={150} invalid={problems.errorTemplate !== undefined} />
            <p className="settings-note">
              <code>{'{{status}}'}</code>, <code>{'{{message}}'}</code> and <code>{'{{errors}}'}</code> are filled in.
            </p>
          </>
        ) : null}
        <Problem text={problems.errorTemplate} />
      </SettingRow>
      <SettingRow label="Common headers" help="Added to every endpoint's responses. A header an endpoint sets wins.">
        <KeyValueTable compact rows={value.headers} onChange={(headers) => { set((r) => ({ ...r, headers: [...headers] })); }} createRow={emptyHeaderRow} labels={headerLabels('Common headers')} />
        <Problem text={problems.responseHeaders} />
      </SettingRow>
      <SettingRow
        label="Response templates"
        help={
          <>
            A response you reuse. Use one as an endpoint or scenario body with <code>{'{ "template": "name", "with": { "message": "Gone" } }'}</code>, and <code>{'{{with.message}}'}</code> is filled in.
          </>
        }
      >
        {value.templates.length === 0 ? <p className="settings-note">No templates yet.</p> : null}
        {value.templates.map((item) => (
          <TemplateBlock
            key={item.key}
            item={item}
            onChange={(next) => { set((r) => ({ ...r, templates: r.templates.map((t) => (t.key === item.key ? next : t)) })); }}
            onDelete={() => { set((r) => ({ ...r, templates: r.templates.filter((t) => t.key !== item.key) })); }}
          />
        ))}
        <Problem text={problems.templates} />
        <form
          className="settings-inline"
          aria-label="New template"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <input aria-label="New template name" placeholder="notFound" autoComplete="off" value={name} onChange={(event) => { setName(event.target.value); }} />
          <button type="submit">Add template</button>
        </form>
        {nameProblem === null ? null : <p className="settings-problem">{nameProblem}</p>}
      </SettingRow>
    </>
  );
}
