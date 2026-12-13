import { useId, type ReactNode } from 'react';

/**
 * One setting: its name and a line of help on the left, its control on the right (S1). With `htmlFor` the name labels
 * that one control and the help describes it (`${htmlFor}-help`); without it the controls form a named group. A `wide`
 * row puts its control under the name, for a table that needs the whole width.
 */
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
            {help}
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

/** A checkbox drawn as a switch. Its name comes from the row (`id` with `SettingRow htmlFor`) or from `label`. */
export function Switch({ id, checked, onChange, label }: { id?: string; checked: boolean; onChange: (next: boolean) => void; label?: string }) {
  return (
    <input
      id={id}
      type="checkbox"
      role="switch"
      className="settings-switch"
      checked={checked}
      aria-label={label}
      aria-describedby={id === undefined ? undefined : `${id}-help`}
      onChange={(event) => {
        onChange(event.target.checked);
      }}
    />
  );
}
