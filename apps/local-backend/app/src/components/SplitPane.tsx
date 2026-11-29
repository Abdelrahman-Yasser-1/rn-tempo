import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

import './split-pane.css';

export type SplitPaneProps = Readonly<{
  label: string; orientation?: 'horizontal' | 'vertical'; first: ReactNode; second: ReactNode;
  /** First pane percentage. maxSize is 100 minus the second pane's minimum. */
  size: number; minSize?: number; maxSize?: number; defaultSize?: number;
  onChange: (size: number) => void; onPersist?: (size: number) => void;
}>;
export function SplitPane({ label, orientation = 'horizontal', first, second, size, minSize = 10, maxSize = 90, defaultSize = 50, onChange, onPersist }: SplitPaneProps) {
  const id = useId(); const root = useRef<HTMLDivElement>(null);
  const minimum = Math.max(0, Math.min(100, Number.isFinite(minSize) ? minSize : 10));
  const maximum = Math.max(minimum, Math.min(100, Number.isFinite(maxSize) ? maxSize : 90));
  const clamp = (value: number) => Math.max(minimum, Math.min(maximum, Number.isFinite(value) ? value : 50));
  const value = clamp(size);
  const drag = useRef<{ value: number; original: number } | null>(null);
  useEffect(() => {
    const move = (event: PointerEvent) => {
      if (!drag.current || !root.current) return;
      const rect = root.current.getBoundingClientRect();
      const length = orientation === 'horizontal' ? rect.width : rect.height;
      if (length <= 0) return;
      const position = orientation === 'horizontal' ? event.clientX - rect.left : event.clientY - rect.top;
      const next = Math.max(minimum, Math.min(maximum, position / length * 100));
      if (!Number.isFinite(next)) return;
      drag.current.value = next; onChange(next);
    };
    const end = () => { if (drag.current) { const next = drag.current.value; drag.current = null; onPersist?.(next); } };
    const cancel = () => { if (drag.current) { const original = drag.current.original; drag.current = null; onChange(original); } };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', cancel);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', cancel); };
  }, [orientation, minimum, maximum, onChange, onPersist]);
  const commit = (next: number) => { const bounded = clamp(next); onChange(bounded); onPersist?.(bounded); };
  return <div className="md-split-pane" ref={root} data-orientation={orientation}>
    <div id={`${id}-first`} className="md-split-content" style={{ flexBasis: `${value}%` }}>{first}</div>
    <div role="separator" tabIndex={0} aria-label={label} aria-controls={`${id}-first ${id}-second`} aria-orientation={orientation === 'horizontal' ? 'vertical' : 'horizontal'} aria-valuenow={value} aria-valuemin={minimum} aria-valuemax={maximum}
      className="md-split-separator" onDoubleClick={() => { commit(defaultSize); }}
      onPointerDown={(event) => { if (event.button !== 0) return; event.preventDefault(); event.currentTarget.focus(); drag.current = { value, original: value }; }}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 10 : 1;
        let next: number | undefined;
        if (event.key === 'Enter') next = defaultSize;
        else if (event.key === 'Home') next = minimum;
        else if (event.key === 'End') next = maximum;
        else if (event.key === (orientation === 'horizontal' ? 'ArrowRight' : 'ArrowDown')) next = value + step;
        else if (event.key === (orientation === 'horizontal' ? 'ArrowLeft' : 'ArrowUp')) next = value - step;
        if (next !== undefined) { event.preventDefault(); commit(next); }
      }} />
    <div id={`${id}-second`} className="md-split-content" style={{ flexBasis: `${100 - value}%` }}>{second}</div>
  </div>;
}
