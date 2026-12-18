import { HelpIcon } from '../guide/HelpIcon';
import { useId, type ReactNode } from 'react';

import { Switch as ControlSwitch } from '../ui/controls';

/**
 * One setting: its name and a line of help on the left, its control on the right (S1). With `htmlFor` the name labels
 * that one control and the help describes it (`${htmlFor}-help`); without it the controls form a named group. A `wide`
 * row puts its control under the name, for a table that needs the whole width.
 */
/** Help under a label is one sentence; the rest opens from ? beside it (UX-19). */
function ShortHelp({ text }: Readonly<{ text: string }>) {
  const split = /^(.+?[.!?])\s+(\S.*)$/s.exec(text);
  if (split === null) return text;
  return (
    <>
      {split[1]} <HelpIcon text={split[2] ?? ''} />
    </>
  );
}

export function SettingRow({ label, help, htmlFor, wide = false, children }: { label: string; help?: ReactNode; htmlFor?: string; wide?: boolean; children: ReactNode }) {
  const id = useId();
  const helpId = htmlFor === undefined ? `${id}-help` : `${htmlFor}-help`;
  return (
    <div className={wide ? 'settings-row wide' : 'settings-row'}>
      <div>
        {htmlFor === undefined ? (
          <span id={`${id}-label`} className="settings-row-label">
            {label}
          </span>
        ) : (
          <label htmlFor={htmlFor} className="settings-row-label">
            {label}
          </label>
        )}
        {help === undefined ? null : (
          <p id={helpId} className="settings-row-help">
            {typeof help === 'string' ? <ShortHelp text={help} /> : help}
          </p>
        )}
      </div>
      {htmlFor === undefined ? (
        <div className="settings-control" role="group" aria-labelledby={`${id}-label`} aria-describedby={help === undefined ? undefined : helpId}>
          {children}
        </div>
      ) : (
        <div className="settings-control">{children}</div>
      )}
    </div>
  );
}

/** The shared switch, named by the row (`id` with `SettingRow htmlFor`) or by `label`; it points at the row's help text. */
export function Switch({ id, checked, onChange, label, disabled }: { id?: string; checked: boolean; onChange: (next: boolean) => void; label?: string; disabled?: boolean }) {
  return <ControlSwitch id={id} checked={checked} onChange={onChange} label={label} disabled={disabled} describedBy={id === undefined ? undefined : `${id}-help`} />;
}
