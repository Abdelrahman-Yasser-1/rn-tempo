import { useId, type ComponentProps, type ReactNode } from 'react';

import styles from './ui.module.css';

type Shared = { label: ReactNode; hint?: ReactNode; error?: ReactNode };

function useDescription({ hint, error }: Pick<Shared, 'hint' | 'error'>) {
  const id = useId();
  const hasText = Boolean(error || hint);
  return {
    aria: {
      id,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': hasText ? `${id}-text` : undefined,
      className: styles['input'],
    } as const,
    text: hasText ? (
      <span id={`${id}-text`} className={error ? styles['fieldError'] : styles['hint']}>
        {error || hint}
      </span>
    ) : null,
  };
}

export function TextField({ label, hint, error, ...props }: Shared & ComponentProps<'input'>) {
  const { aria, text } = useDescription({ hint, error });
  return (
    <div className={styles['field']}>
      <label className={styles['label']} htmlFor={aria.id}>
        {label}
      </label>
      <input {...props} {...aria} />
      {text}
    </div>
  );
}

export function TextArea({ label, hint, error, ...props }: Shared & ComponentProps<'textarea'>) {
  const { aria, text } = useDescription({ hint, error });
  return (
    <div className={styles['field']}>
      <label className={styles['label']} htmlFor={aria.id}>
        {label}
      </label>
      <textarea {...props} {...aria} />
      {text}
    </div>
  );
}

export function SelectField({ label, hint, error, ...props }: Shared & ComponentProps<'select'>) {
  const { aria, text } = useDescription({ hint, error });
  return (
    <div className={styles['field']}>
      <label className={styles['label']} htmlFor={aria.id}>
        {label}
      </label>
      <select {...props} {...aria} />
      {text}
    </div>
  );
}

/** For the authenticator app: phones show numbers to type, and password managers fill it in. */
export function CodeField(props: Shared & ComponentProps<'input'>) {
  return (
    <TextField
      {...props}
      name="code"
      dir="ltr"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      required
    />
  );
}
