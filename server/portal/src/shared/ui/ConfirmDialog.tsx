import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from './Button.tsx';
import styles from './ui.module.css';

type Props = {
  title: string;
  /** Names the action again: "Disable Nour", never "OK". Without it there is only something to read. */
  confirm?: string | undefined;
  cancel?: string;
  look?: 'primary' | 'danger';
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
};

/** Render it to open it. The browser keeps the focus inside, closes it with Escape and returns the focus. */
export function ConfirmDialog(props: Props) {
  const { title, confirm, cancel, look = 'danger', isBusy = false, children } = props;
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className={styles['dialog']}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        props.onCancel();
      }}
    >
      <div className={styles['dialogBody']}>
        <h2 id={id}>{title}</h2>
        {children}
        <div className={styles['actions']}>
          {confirm ? (
            <Button look={look} disabled={isBusy} onClick={props.onConfirm}>
              {confirm}
            </Button>
          ) : null}
          <Button onClick={props.onCancel}>{cancel ?? t('common.cancel')}</Button>
        </div>
      </div>
    </dialog>
  );
}
