import { useId, type ReactNode } from 'react';

import styles from './ui.module.css';

type Props<T extends string> = {
  label: string;
  options: readonly (readonly [value: T, text: ReactNode])[];
  chosen: T;
  onChoose: (value: T) => void;
};

/** One of a few, all in sight. */
export function Choices<T extends string>({ label, options, chosen, onChoose }: Props<T>) {
  const id = useId();
  return (
    <fieldset className={styles['choices']}>
      <legend className={styles['label']}>{label}</legend>
      {options.map(([value, text]) => (
        <label key={value} className={styles['choice']}>
          <input
            type="radio"
            name={id}
            checked={value === chosen}
            onChange={() => {
              onChoose(value);
            }}
          />
          <span>{text}</span>
        </label>
      ))}
    </fieldset>
  );
}
