import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import './feedback.css';

export type ConfirmDialogProps = Readonly<{
  open: boolean; title: string; description: string; confirmLabel: string; cancelLabel: string;
  danger?: boolean; onConfirm: () => void; onCancel: () => void;
}>;
export function ConfirmDialog({ open, ...props }: ConfirmDialogProps) {
  return open ? <OpenConfirmation {...props} /> : null;
}
function OpenConfirmation({ title, description, confirmLabel, cancelLabel, danger, onConfirm, onCancel }: Omit<ConfirmDialogProps, 'open'>) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [previous] = useState(() => document.activeElement instanceof HTMLElement ? document.activeElement : null);
  useEffect(() => {
    cancel.current?.focus();
    const contain = (event: FocusEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) cancel.current?.focus();
    };
    document.addEventListener('focusin', contain);
    return () => { document.removeEventListener('focusin', contain); if (previous?.isConnected) previous.focus(); };
  }, [previous]);
  return createPortal(<div className="md-confirm-backdrop"><div ref={root} className="md-confirm" role="alertdialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
    onKeyDown={(event) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel(); }
      if (event.key === 'Tab') {
        const buttons = [...(root.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
        const first = buttons[0]; const last = buttons.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }}>
    <h2 id={`${id}-title`}>{title}</h2><p id={`${id}-description`}>{description}</p>
    <div className="md-confirm-actions"><button ref={cancel} type="button" onClick={onCancel}>{cancelLabel}</button>
      <button type="button" className={danger ? 'md-confirm-danger' : 'md-confirm-primary'} onClick={onConfirm}>{confirmLabel}</button></div>
  </div></div>, document.body);
}
