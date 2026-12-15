import { useState, type ReactNode } from 'react';

import { FIELD_TYPES, type FieldDef, type FieldType } from '../api/types';
import { ErrorNote } from '../ui/bits';
import { Modal } from '../ui/Modal';
import { draftOf, TYPE_WORDS, type FieldDraft } from './fields';
import { Checkbox } from '../ui/controls';

/** Add a field, change one (its name stays; Rename changes it), or rename one. */
export type FieldMode = Readonly<{ kind: 'add' }> | Readonly<{ kind: 'edit' | 'rename'; field: FieldDef }>;

const titleOf = (mode: FieldMode) => (mode.kind === 'add' ? 'Add a field' : mode.kind === 'edit' ? `Change ${mode.field.name}` : `Rename ${mode.field.name}`);
const submitOf = (mode: FieldMode) => (mode.kind === 'add' ? 'Add field' : mode.kind === 'edit' ? 'Save change' : 'Rename');

/** The form of one field: name, every type the engine has, the type's details, Required and Every value different. */
function FieldForm({ draft, others, onChange, locked }: Readonly<{ draft: FieldDraft; others: readonly string[]; onChange: (draft: FieldDraft) => void; locked: boolean }>) {
  return (
    <>
      <div className="row">
        <label className="grow">
          Name
          <input value={draft.name} disabled={locked} placeholder="price" onChange={(event) => { onChange({ ...draft, name: event.target.value }); }} />
        </label>
        <label>
          Type
          <select value={draft.type} onChange={(event) => { onChange({ ...draft, type: event.target.value as FieldType }); }}>
            {FIELD_TYPES.map((type) => <option key={type} value={type}>{TYPE_WORDS[type]}</option>)}
          </select>
        </label>
      </div>
      {draft.type === 'enum' ? (
        <label>
          Allowed values (separated by commas)
          <input value={draft.enumValues} placeholder="pending, paid, shipped" onChange={(event) => { onChange({ ...draft, enumValues: event.target.value }); }} />
        </label>
      ) : null}
      {draft.type === 'relation' ? (
        <label>
          Links to
          <select value={draft.relationTo} onChange={(event) => { onChange({ ...draft, relationTo: event.target.value }); }}>
            <option value="">(choose a table)</option>
            {others.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      ) : null}
      <div className="row">
        <label className="check">
          <Checkbox checked={draft.required} onChange={(event) => { onChange({ ...draft, required: event.target.checked }); }} />
          Required
        </label>
        <label className="check">
          <Checkbox checked={draft.unique} onChange={(event) => { onChange({ ...draft, unique: event.target.checked }); }} />
          Every value different
        </label>
      </div>
    </>
  );
}

/**
 * The dialog for one field. A new type empties the field in every record, so the form says so before saving; the
 * engine then names how many values would go and the sheet asks again.
 */
export function FieldDialog({ mode, others, busy, error, onCancel, onSave, children }: Readonly<{
  mode: FieldMode;
  others: readonly string[];
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: (draft: FieldDraft) => void;
  /** Shown inside this dialog: the engine's list of what the change would delete. */
  children?: ReactNode;
}>) {
  const [draft, setDraft] = useState<FieldDraft>(() => draftOf(mode.kind === 'add' ? undefined : mode.field));
  const retyped = mode.kind === 'edit' && draft.type !== mode.field.type;
  return (
    <Modal title={titleOf(mode)} onClose={onCancel}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); onSave(draft); }}>
        {mode.kind === 'rename' ? (
          <label>
            New name
            <input value={draft.name} onChange={(event) => { setDraft({ ...draft, name: event.target.value }); }} />
          </label>
        ) : (
          <FieldForm draft={draft} others={others} onChange={setDraft} locked={mode.kind === 'edit'} />
        )}
        {mode.kind === 'add' ? <p className="muted">Start with a lowercase letter, then letters, digits or _. Every record also has an id.</p> : null}
        {retyped ? (
          <p className="warning" role="status">
            {`A new type empties ${mode.field.name} in every record. Before anything is deleted you see how many values would go.`}
          </p>
        ) : null}
        {mode.kind === 'rename' ? <p className="muted">Records keep their values, and the table's endpoints follow the new name.</p> : null}
        <ErrorNote error={error} />
        <div className="row end">
          <button type="button" onClick={onCancel}>Cancel</button>
          <button type="submit" className="primary" disabled={busy || draft.name.trim() === ''}>{submitOf(mode)}</button>
        </div>
      </form>
      {children}
    </Modal>
  );
}
