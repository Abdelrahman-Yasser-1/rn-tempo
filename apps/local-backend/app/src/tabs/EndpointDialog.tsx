import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { CollectionDef, EndpointDef, EndpointType, ResponseTemplateDef } from '../api/types';
import { blankForm, changeType, endpointFrom, ENDPOINT_TYPES, formFrom, newId, problemsOf, type EndpointForm } from '../lib/endpointForm';
import { errorMessage } from '../lib/errors';
import { RouteFields } from '../mocks/RouteFields';
import { Modal } from '../ui/Modal';
import { ErrorNote, Hint } from '../ui/bits';

interface Props {
  backend: string;
  collections: CollectionDef[];
  existingIds: ReadonlySet<string>;
  /** The backend's response templates, to wrap with or use as a body. */
  templates?: Record<string, ResponseTemplateDef>;
  /** The endpoint being edited, or the one being copied (then `copy` is set). */
  endpoint?: EndpointDef;
  copy?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

/** One form for every endpoint type: the fields below the type change with it (`RouteFields`). */
export function EndpointDialog({ backend, collections, existingIds, templates = {}, endpoint, copy = false, onClose, onSaved }: Props) {
  const api = useApi();
  const editing = endpoint !== undefined && !copy;
  const [form, setForm] = useState<EndpointForm>(() => {
    if (endpoint === undefined) return blankForm('crud', collections);
    const loaded = formFrom(endpoint, collections);
    return copy ? { ...loaded, path: `${loaded.path}-copy` } : loaded;
  });
  const [shown, setShown] = useState(false);
  const problems = problemsOf(form);
  const problem = (field: string) => (shown ? problems.find((item) => item.field === field)?.message : undefined);

  const save = useMutation({
    mutationFn: async () => {
      const id = editing ? endpoint.id : newId(form.method, form.path, existingIds);
      const made = endpointFrom(form, id, endpoint);
      // A copy is a new endpoint of your own: it is not what an import made.
      const body = editing ? made : (Object.fromEntries(Object.entries(made).filter(([key]) => key !== 'importedFrom')) as unknown as typeof made);
      if (editing) await adminSend(api, backend, 'PUT', `/endpoints/${encodeURIComponent(id)}`, body);
      else await adminSend(api, backend, 'POST', '/endpoints', body);
    },
    onSuccess: onSaved,
  });

  const submit = () => {
    setShown(true);
    if (problems.length === 0) save.mutate();
  };
  const field = (key: string, label: string, control: React.ReactNode, hint?: string) => (
    <label>
      <span>
        {label} {hint === undefined ? null : <Hint text={hint} />}
      </span>
      {control}
      {problem(key) === undefined ? null : <span className="error">{problem(key)}</span>}
    </label>
  );

  return (
    <Modal title={editing ? 'Edit endpoint' : copy ? 'Duplicate endpoint' : 'Add endpoint'} onClose={onClose} wide>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {field(
          'type',
          'What should it do?',
          <select
            value={form.type}
            onChange={(event) => {
              setForm(changeType(form, event.target.value as EndpointType, collections));
            }}
          >
            {ENDPOINT_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>,
          ENDPOINT_TYPES.find((type) => type.value === form.type)?.hint,
        )}

        <RouteFields
          backend={backend}
          form={form}
          setForm={setForm}
          problem={problem}
          collections={collections}
          templates={templates}
          {...(endpoint === undefined ? {} : { endpoint })}
          copy={copy}
        />
        <ErrorNote error={save.error === null ? null : errorMessage(save.error)} />
        <div className="row end">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={save.isPending}>
            {editing ? 'Save endpoint' : 'Add endpoint'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
