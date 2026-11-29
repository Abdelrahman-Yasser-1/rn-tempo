import { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import { positionOverlay } from './Popover';
import './overlays.css';

export type TooltipProps = Readonly<{
  children: ReactElement<{ id?: string; 'aria-describedby'?: string }>; text: string; disabledReason?: string; delay?: number;
}>;
export function Tooltip({ children, text, disabledReason, delay = 500 }: TooltipProps) {
  const id = useId();
  const targetId = children.props.id ?? `${id}-target`;
  const [shown, setShown] = useState(false);
  const wrapper = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const focused = useRef(false); const hovered = useRef(false);
  const clear = () => { clearTimeout(timer.current); timer.current = undefined; };
  useEffect(() => () => { clearTimeout(timer.current); }, []);
  useLayoutEffect(() => {
    if (!shown) return;
    const position = () => { if (tip.current && wrapper.current) positionOverlay(tip.current, wrapper.current); };
    position(); window.addEventListener('resize', position); window.addEventListener('scroll', position, true);
    return () => { window.removeEventListener('resize', position); window.removeEventListener('scroll', position, true); };
  }, [shown]);
  const description = [children.props['aria-describedby'], shown ? id : undefined].filter(Boolean).join(' ') || undefined;
  return <span ref={wrapper} className="md-tooltip-anchor" data-disabled={Boolean(disabledReason)} tabIndex={disabledReason ? 0 : undefined}
    role={disabledReason ? 'group' : undefined} aria-labelledby={disabledReason ? targetId : undefined} aria-disabled={disabledReason ? true : undefined}
    aria-describedby={disabledReason && shown ? id : undefined}
    onMouseEnter={() => { hovered.current = true; clear(); timer.current = setTimeout(() => { setShown(true); }, Math.max(0, delay)); }}
    onMouseLeave={() => { hovered.current = false; clear(); if (!focused.current) setShown(false); }}
    onFocus={() => { focused.current = true; clear(); setShown(true); }}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) { focused.current = false; clear(); if (!hovered.current) setShown(false); } }}
    onKeyDown={(event) => { if (event.key === 'Escape' && shown) { event.preventDefault(); event.stopPropagation(); clear(); setShown(false); } }}>
    {cloneElement(children, { id: disabledReason ? targetId : children.props.id, 'aria-describedby': disabledReason ? children.props['aria-describedby'] : description })}
    {shown && <span ref={tip} id={id} role="tooltip" className="md-tooltip">{disabledReason ?? text}</span>}
  </span>;
}
