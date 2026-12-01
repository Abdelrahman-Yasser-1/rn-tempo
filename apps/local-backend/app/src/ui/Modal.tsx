import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';

const FOCUSABLE = 'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * A dialog over the page: it takes focus, keeps Tab inside, closes on Escape and gives focus back.
 * Not the `<dialog>` element, so it behaves the same in the webview and in tests.
 */
export function Modal({ title, onClose, children, wide = false, sheet = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; sheet?: boolean }) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusFirst = () => {
      (box.current?.querySelector<HTMLElement>(FOCUSABLE) ?? box.current)?.focus();
    };
    focusFirst();
    const contain = (event: FocusEvent) => {
      if (event.target instanceof Node && !box.current?.contains(event.target)) focusFirst();
    };
    document.addEventListener('focusin', contain);
    return () => {
      document.removeEventListener('focusin', contain);
      before?.focus();
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || box.current === null) return;
    const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    if (first === undefined || last === undefined) {
      event.preventDefault();
      box.current.focus();
      return;
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className={sheet ? 'overlay guide-overlay' : 'overlay'}>
      <div ref={box} className={sheet ? 'modal guide-sheet' : wide ? 'modal wide' : 'modal'} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onKeyDown={onKeyDown}>
        <div className="modal-heading"><h2 id={titleId}>{title}</h2><button type="button" className="modal-close" onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}
