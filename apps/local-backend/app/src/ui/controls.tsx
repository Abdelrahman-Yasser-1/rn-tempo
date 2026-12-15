import { useId, useRef, useState } from 'react';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, Ref } from 'react';

import { ContextMenu, menuPosition } from '../components/ContextMenu';
import type { MenuPosition } from '../components/ContextMenu';

import './controls.css';

/*
 * The Night Yard controls (T17.M5). Every checkbox, radio, switch, file picker and menu button in the app comes from
 * here, so the raw `<input type="checkbox|radio|file">` markup lives in this file only (a test enforces it).
 */

type NativeProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> & { ref?: Ref<HTMLInputElement> };

const join = (...names: readonly (string | false | undefined)[]) => names.filter((name) => typeof name === 'string' && name !== '').join(' ');

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & { variant?: 'secondary' | 'primary' | 'ghost' | 'danger'; size?: 'md' | 'sm'; type?: 'button' | 'submit' };

/** A button in one of the design's four styles (see ui/base.css). It is `type="button"` unless you say `submit`. */
export function Button({ variant = 'secondary', size = 'md', type = 'button', className, ...rest }: ButtonProps) {
  return <button {...rest} type={type} className={join(variant !== 'secondary' && variant, size === 'sm' && 'sm', className)} />;
}

/** A checkbox drawn from the tokens. It takes every native input prop, so `checked`, `onChange(event)` and `ref` work as before. */
export function Checkbox({ className, ...rest }: NativeProps) {
  return <input {...rest} type="checkbox" className={join('md-check', className)} />;
}

/** One radio drawn from the tokens. Use `RadioGroup` for a set of choices. */
export function Radio({ className, ...rest }: NativeProps) {
  return <input {...rest} type="radio" className={join('md-radio', className)} />;
}

export type SwitchProps = Readonly<{
  checked: boolean;
  onChange: (next: boolean) => void;
  /** The accessible name when no visible label points at the switch with `htmlFor`. */
  label?: string;
  id?: string;
  disabled?: boolean;
  describedBy?: string;
  className?: string;
}>;

/** An on/off switch: a button with `role="switch"`, 30 by 17 in any flex direction (T17.M6). */
export function Switch({ checked, onChange, label, id, disabled, describedBy, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      className={join('md-switch', className)}
      disabled={disabled}
      onClick={() => {
        onChange(!checked);
      }}
    >
      <i aria-hidden="true" />
    </button>
  );
}

export type RadioOption<T extends string> = Readonly<{ value: T; label: ReactNode; description?: ReactNode; disabled?: boolean; ariaLabel?: string }>;
export type RadioGroupProps<T extends string> = Readonly<{
  name: string;
  value: T | null;
  onChange: (value: T) => void;
  options: readonly RadioOption<T>[];
  /** `cards` is a stack of label and description rows; `segmented` is one compact row of short labels. */
  variant?: 'cards' | 'segmented';
  /** The group's accessible name. */
  label: string;
  disabled?: boolean;
  className?: string;
}>;

/** A set of radios that read as cards (label and description, left aligned) or as a segmented control. */
export function RadioGroup<T extends string>({ name, value, onChange, options, variant = 'cards', label, disabled, className }: RadioGroupProps<T>) {
  const ids = useId();
  return (
    <div role="radiogroup" aria-label={label} className={join(variant === 'cards' ? 'md-radio-cards' : 'md-seg', className)}>
      {options.map((option, index) => {
        const labelId = `${ids}-${index}-label`;
        const descId = `${ids}-${index}-desc`;
        const hasDescription = option.description !== undefined && variant === 'cards';
        return (
          <label key={option.value} className={join(variant === 'cards' ? 'md-radio-card' : 'md-seg-item', value === option.value && 'on')}>
            <Radio
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={disabled === true || option.disabled === true}
              aria-label={option.ariaLabel}
              aria-labelledby={option.ariaLabel === undefined ? labelId : undefined}
              aria-describedby={hasDescription ? descId : undefined}
              className={variant === 'segmented' ? 'md-seg-input' : undefined}
              onChange={() => {
                onChange(option.value);
              }}
            />
            <span className="md-radio-text">
              <span id={labelId} className="md-radio-label">{option.label}</span>
              {hasDescription ? <span id={descId} className="md-radio-desc">{option.description}</span> : null}
            </span>
          </label>
        );
      })}
    </div>
  );
}

export type FilePickerProps = Readonly<{
  /** The group's accessible name. */
  label: string;
  /** The chosen file's name, or null when there is none. */
  fileName: string | null;
  /** A thumbnail or icon drawn before the name. */
  preview?: ReactNode;
  onPick: () => void;
  onClear?: () => void;
  disabled?: boolean;
  /** Shown instead of the name, for example while the file loads. */
  note?: ReactNode;
}>;

/** A button that shows the chosen file's name (or "Choose file…") and opens the app's own file chooser. */
export function FilePicker({ label, fileName, preview, onPick, onClear, disabled, note }: FilePickerProps) {
  return (
    <div className="md-file" role="group" aria-label={label}>
      <button type="button" className="md-file-button" disabled={disabled} onClick={onPick} aria-haspopup="dialog">
        {preview === undefined ? null : <span className="md-file-preview">{preview}</span>}
        <span className={join('md-file-name', fileName === null && 'empty')}>{fileName ?? 'Choose file…'}</span>
      </button>
      {note === undefined ? null : <span className="md-file-note">{note}</span>}
      {fileName !== null && onClear !== undefined ? (
        <button type="button" className="md-file-clear" disabled={disabled} onClick={onClear}>
          Clear
        </button>
      ) : null}
    </div>
  );
}

export type MenuButtonItem = Readonly<{ id: string; label: string; disabledReason?: string; danger?: boolean }>;
export type MenuButtonProps = Readonly<{
  label: string;
  /** What the button shows. Defaults to `label`. */
  children?: ReactNode;
  items: readonly MenuButtonItem[];
  onSelect: (id: string) => void;
  disabled?: boolean;
  className?: string;
}>;

/** A button that opens a menu of actions (replaces a `select` used as a command list). */
export function MenuButton({ label, children, items, onSelect, disabled, className }: MenuButtonProps) {
  const button = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={join('md-menu-button', className)}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={position !== null}
        disabled={disabled}
        onClick={() => {
          if (button.current !== null) setPosition(position === null ? menuPosition(button.current) : null);
        }}
      >
        <span>{children ?? label}</span>
        <svg aria-hidden="true" viewBox="0 0 10 6" width="9" height="6" className="md-menu-caret">
          <path d="m1 1 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <ContextMenu
        label={label}
        position={position}
        onClose={() => {
          setPosition(null);
        }}
        items={items.map((item) => ({
          id: item.id,
          label: item.label,
          danger: item.danger,
          disabledReason: item.disabledReason,
          onSelect: () => {
            setPosition(null);
            onSelect(item.id);
          },
        }))}
      />
    </>
  );
}
