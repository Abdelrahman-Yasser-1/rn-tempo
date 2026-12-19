import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { Definition, EndpointDef, EndpointType } from '../api/types';
import { blankForm, changeType, endpointFrom, formFrom, newId, problemsOf, type EndpointForm } from '../lib/endpointForm';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import { RouteFields } from './RouteFields';
import { Radio } from '../ui/controls';

/** The kinds a route can be, as Add shows them (E6): what each does, in a line. */
export const ROUTE_KINDS: readonly { value: EndpointType; label: string; help: string }[] = [
  { value: 'crud', label: 'Serve a table', help: 'List, get, create, update and delete records.' },
  { value: 'static', label: 'Fixed response', help: 'Always the JSON you write, with scenarios.' },
  { value: 'auth', label: 'Sign in users', help: 'Login, refresh, profile and the other sign-in steps.' },
  { value: 'users', label: 'Manage users', help: 'Add, update or read an app user.' },
  { value: 'upload', label: 'Accept uploads', help: 'Files go to Media.' },
  { value: 'download', label: 'Serve files', help: 'Sends a stored file back by its id.' },
  { value: 'handler', label: 'Run code', help: 'A JavaScript file decides the response.' },
  { value: 'graphql', label: 'GraphQL', help: 'Queries over your tables, or a schema you write.' },
  { value: 'websocket', label: 'WebSocket', help: 'Two-way messages with your app.' },
  { value: 'sse', label: 'Server events', help: 'A one-way stream (SSE).' },
];

export type RouteFormMode = { kind: 'add' } | { kind: 'edit'; endpoint: EndpointDef } | { kind: 'copy'; endpoint: EndpointDef };

export interface RouteFormProps {
  backend: string;
  definition: Definition;
  mode: RouteFormMode;
  onCancel: () => void;
  /** After the route was saved, with its id. */
  onSaved: (id: string) => void;
}

/**
 * A route's form in the Mocks place: its kind as tiles (one radio group), then the fields of that kind,
 * method and path, sign-in, the response shape, speed, faults and scenarios. Adds, edits or duplicates the route.
 */
export function RouteForm({ backend, definition, mode, onCancel, onSaved }: RouteFormProps) {
  const api = useApi();
  const ids = useId();
  const collections = definition.collections ?? [];
  const endpoint = mode.kind === 'add' ? undefined : mode.endpoint;
  const editing = mode.kind === 'edit';
  const [form, setForm] = useState<EndpointForm>(() => {
    if (endpoint === undefined) return blankForm('crud', collections);
    const loaded = formFrom(endpoint, collections);
    return mode.kind === 'copy' ? { ...loaded, path: `${loaded.path}-copy` } : loaded;
  });
  const [shown, setShown] = useState(false);
  const problems = problemsOf(form);
  const problem = (field: string) => (shown ? problems.find((item) => item.field === field)?.message : undefined);

  const save = useMutation({
    mutationFn: async (): Promise<string> => {
      const existing = new Set((definition.endpoints ?? []).map((item) => item.id));
      const id = editing ? mode.endpoint.id : newId(form.method, form.path, existing);
      const made = endpointFrom(form, id, endpoint);
      // A copy is a new route of your own: it is not what an import made.
      const body = editing ? made : (Object.fromEntries(Object.entries(made).filter(([key]) => key !== 'importedFrom')) as unknown as typeof made);
      if (editing) await adminSend(api, backend, 'PUT', `/endpoints/${encodeURIComponent(id)}`, body);
      else await adminSend(api, backend, 'POST', '/endpoints', body);
      return id;
    },
    onSuccess: onSaved,
  });

  const pickKind = (type: EndpointType) => {
    setForm((current) => (current.type === type ? current : changeType(current, type, collections)));
  };

  return (
    <form
      className="mocks-form"
      aria-label={editing ? `Edit ${mode.endpoint.method} ${mode.endpoint.path}` : mode.kind === 'copy' ? 'Duplicate route' : 'New route'}
      onSubmit={(event) => {
        event.preventDefault();
        setShown(true);
        if (problems.length === 0) save.mutate();
      }}
    >
      <fieldset className="mocks-kinds">
        <legend className="mocks-label">What should it do?</legend>
        {ROUTE_KINDS.map((kind) => (
          <label key={kind.value} className="mocks-kind">
            <Radio
              id={`${ids}-kind-${kind.value}`}
              name={`${ids}-kind`}
              value={kind.value}
              checked={form.type === kind.value}
              aria-labelledby={`${ids}-kind-${kind.value}-name`}
              aria-describedby={`${ids}-kind-${kind.value}-help`}
              onChange={() => { pickKind(kind.value); }}
            />
            <b id={`${ids}-kind-${kind.value}-name`}>{kind.label}</b>
            <span id={`${ids}-kind-${kind.value}-help`}>{kind.help}</span>
          </label>
        ))}
      </fieldset>
      <div className="mocks-form-fields stack">
        <RouteFields
          backend={backend}
          form={form}
          setForm={setForm}
          problem={problem}
          collections={collections}
          templates={definition.responseTemplates ?? {}}
          {...(endpoint === undefined ? {} : { endpoint })}
          copy={mode.kind === 'copy'}
        />
      </div>
      <ErrorNote error={save.error === null ? null : errorMessage(save.error)} />
      <div className="mocks-form-foot">
        {shown && problems.length > 0 ? (
          <span className="mocks-muted" role="status">
            {problems.length === 1 ? '1 field needs a fix.' : `${String(problems.length)} fields need a fix.`}
          </span>
        ) : null}
        <span className="mocks-form-buttons">
          <button type="button" onClick={onCancel}>Cancel</button>
          <button type="submit" className="primary" disabled={save.isPending}>
            {editing ? 'Save route' : 'Add route'}
          </button>
        </span>
      </div>
    </form>
  );
}
