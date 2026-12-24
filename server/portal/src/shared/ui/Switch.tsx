import type { ReactNode } from 'react';

import styles from './ui.module.css';

type Props = {
  label: ReactNode;
  /** For screen readers, when the words next to the switch are not enough. */
  name?: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
};

export function Switch({ label, name, isOn, onChange }: Props) {
  return (
    <label className={styles['switchLine']}>
      <input
        type="checkbox"
        role="switch"
        className={styles['switch']}
        aria-label={name}
        checked={isOn}
        onChange={({ target }) => {
          onChange(target.checked);
        }}
      />
      {label}
    </label>
  );
}
