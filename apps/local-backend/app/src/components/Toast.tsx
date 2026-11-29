import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import './feedback.css';

export type ToastMessage = Readonly<{
  message: string;
  tone?: 'info' | 'error';
  /** Milliseconds; zero keeps an actionable toast until explicitly dismissed. */
  duration?: number;
  undo?: Readonly<{ label: string; onClick: () => void }>;
}>;
export type ToastProps = ToastMessage & Readonly<{ dismissLabel: string; onDismiss: () => void }>;
type Notice = ToastMessage & { id: number; returnFocus: HTMLElement | null };
type ToastAPI = Readonly<{ addToast: (toast: ToastMessage) => number; dismissToast: (id: number) => void }>;
const ToastContext = createContext<ToastAPI | null>(null);

export function useToast(): ToastAPI {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast requires ToastProvider');
  return context;
}

export function Toast({ message, tone = 'info', duration = 5000, undo, dismissLabel, onDismiss }: ToastProps) {
  const remaining = useRef(duration);
  const started = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hovering = useRef(false);
  const focusing = useRef(false);
  const dismiss = useRef(onDismiss);
  useEffect(() => { dismiss.current = onDismiss; }, [onDismiss]);
  const pause = () => {
    if (timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    remaining.current = Math.max(0, remaining.current - (Date.now() - started.current));
  };
  const resume = () => {
    if (duration <= 0 || hovering.current || focusing.current || timer.current !== undefined) return;
    started.current = Date.now();
    timer.current = setTimeout(() => { timer.current = undefined; dismiss.current(); }, remaining.current);
  };
  useEffect(() => {
    remaining.current = duration;
    if (duration > 0) {
      started.current = Date.now();
      timer.current = setTimeout(() => { timer.current = undefined; dismiss.current(); }, duration);
    }
    return () => { clearTimeout(timer.current); timer.current = undefined; };
  }, [duration]);
  return <div className="md-toast" role={tone === 'error' ? 'alert' : 'status'} aria-live={tone === 'error' ? 'assertive' : 'polite'} aria-atomic="true"
    onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onDismiss(); } }}
    onMouseEnter={() => { hovering.current = true; pause(); }} onMouseLeave={() => { hovering.current = false; resume(); }}
    onFocus={() => { focusing.current = true; pause(); }} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) { focusing.current = false; resume(); }
    }}>
    <span>{message}</span>
    {undo && <button type="button" onClick={() => { onDismiss(); undo.onClick(); }}>{undo.label}</button>}
    <button type="button" aria-label={dismissLabel} onClick={onDismiss}><span aria-hidden="true">×</span></button>
  </div>;
}

export function ToastProvider({ children, label, dismissLabel, maxVisible = 3 }: Readonly<{
  children: ReactNode; label: string; dismissLabel: string; maxVisible?: number;
}>) {
  const [queue, setQueue] = useState<readonly Notice[]>([]);
  const sequence = useRef(0);
  const host = useRef<HTMLDivElement>(null);
  const dismissToast = useCallback((id: number) => { setQueue((previous) => previous.filter((toast) => toast.id !== id)); }, []);
  const addToast = useCallback((toast: ToastMessage) => {
    const id = ++sequence.current;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQueue((previous) => [...previous, { ...toast, id, returnFocus }]);
    return id;
  }, []);
  const limit = Number.isFinite(maxVisible) ? Math.max(1, Math.floor(maxVisible)) : 3;
  const visible = queue.slice(0, limit);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const focused = host.current?.querySelector<HTMLElement>('[data-toast-id]:focus-within');
      const toast = focused ? visible.find((item) => String(item.id) === focused.dataset.toastId) : visible.at(-1);
      if (toast) { event.preventDefault(); dismissToast(toast.id); }
    };
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('keydown', escape); };
  }, [visible, dismissToast]);
  return <ToastContext value={{ addToast, dismissToast }}>{children}<div className="md-toasts" role="region" aria-label={label} ref={host}>
    {visible.map((toast) => <ToastEntry key={toast.id} toast={toast} dismissLabel={dismissLabel} onDismiss={() => { dismissToast(toast.id); }} />)}
  </div></ToastContext>;
}
function ToastEntry({ toast, dismissLabel, onDismiss }: Readonly<{ toast: Notice; dismissLabel: string; onDismiss: () => void }>) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = root.current;
    return () => {
      if (element?.contains(document.activeElement) && toast.returnFocus?.isConnected) toast.returnFocus.focus();
    };
  }, [toast.returnFocus]);
  return <div ref={root} data-toast-id={toast.id}><Toast {...toast} dismissLabel={dismissLabel} onDismiss={onDismiss} /></div>;
}
