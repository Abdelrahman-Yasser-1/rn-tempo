import { useEffect, useLayoutEffect, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';

import './overlays.css';

export type PopoverProps = Readonly<{
  open: boolean; anchorRef: RefObject<HTMLElement | null>; label: string; children: ReactNode; onClose: () => void; container?: Element;
}>;
/** Positions a measured fixed overlay, flipping above and clamping oversized content. */
export function positionOverlay(root: HTMLElement, anchor: HTMLElement) {
  const rect = anchor.getBoundingClientRect(); const box = root.getBoundingClientRect();
  const top = rect.bottom + box.height > window.innerHeight ? rect.top - box.height : rect.bottom;
  root.style.left = `${Math.max(0, Math.min(rect.left, window.innerWidth - box.width))}px`;
  root.style.top = `${Math.max(0, Math.min(top, window.innerHeight - box.height))}px`;
}
export function Popover({ open, ...props }: PopoverProps) { return open ? <OpenPopover {...props} /> : null; }
function OpenPopover({ anchorRef, label, children, onClose, container = document.body }: Omit<PopoverProps, 'open'>) {
  const root = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useLayoutEffect(() => {
    const reposition = () => { if (root.current && anchorRef.current) positionOverlay(root.current, anchorRef.current); };
    reposition();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(reposition);
    if (root.current) observer?.observe(root.current);
    if (anchorRef.current) observer?.observe(anchorRef.current);
    window.addEventListener('resize', reposition); window.addEventListener('scroll', reposition, true);
    return () => { observer?.disconnect(); window.removeEventListener('resize', reposition); window.removeEventListener('scroll', reposition, true); };
  }, [anchorRef]);
  useEffect(() => {
    const element = root.current; const previous = anchorRef.current;
    (element?.querySelector<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]') ?? element)?.focus();
    const outside = (event: PointerEvent | MouseEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target) && !anchorRef.current?.contains(event.target)) close.current(); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('click', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('click', outside);
      if (previous?.isConnected && (element?.contains(document.activeElement) || document.activeElement === document.body)) previous.focus();
    };
  }, [anchorRef]);
  return createPortal(<div ref={root} className="md-popover" role="dialog" aria-label={label} tabIndex={-1}
    onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); } }}
    onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) onClose(); }}>{children}</div>, container);
}
