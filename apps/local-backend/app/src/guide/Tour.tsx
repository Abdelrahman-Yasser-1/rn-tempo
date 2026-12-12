import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { TOURS_SEEN } from './Tip';
import { TOUR_STEPS } from './tourSteps';
import type { TourDef } from './tours';
import './guide.css';

type Box = Readonly<{ top: number; left: number; width: number; height: number }>;
const PAD = 6;
const CARD_WIDTH = 300;

/** Tours finished or left; Reset tips and tours clears them. */
export function markTourSeen(id: string): void {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(TOURS_SEEN) ?? '[]');
    const seen = Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
    localStorage.setItem(TOURS_SEEN, JSON.stringify([...new Set([...seen, id])]));
  } catch { /* The tour can still be taken; it is only not remembered. */ }
}

function measure(selector: string): Box | null {
  const element = document.querySelector(selector);
  if (!(element instanceof HTMLElement)) return null;
  const rect = element.getBoundingClientRect();
  return { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 };
}
const same = (a: Box | null, b: Box | null) => a === b || (a !== null && b !== null && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);

/** Where the card goes: below the lit part, above it when there is no room, or in the middle with nothing lit. */
function cardStyle(box: Box | null): CSSProperties {
  if (box === null) return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
  const left = Math.max(8, Math.min(box.left, window.innerWidth - CARD_WIDTH - 8));
  return box.top + box.height + 180 < window.innerHeight
    ? { top: box.top + box.height + 8, left }
    : { top: Math.max(8, box.top - 8), left, transform: 'translateY(-100%)' };
}

/**
 * A tour (X6, T17.J5): the window is dimmed and one part is lit at a time, with a card beside it. → or ↵ goes on,
 * ← goes back, Esc leaves at any step without asking. Focus stays in the card and goes back where it was after.
 */
export function Tour({ tour, onEnd }: Readonly<{ tour: TourDef; onEnd: () => void }>) {
  const titleId = useId();
  const card = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const steps = TOUR_STEPS[tour.id] ?? [];
  const step = steps[index];
  const last = index === steps.length - 1;
  const end = () => { markTourSeen(tour.id); onEnd(); };
  const next = () => { if (last) end(); else setIndex(index + 1); };
  const back = () => { setIndex(Math.max(0, index - 1)); };

  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => { if (before?.isConnected) before.focus(); };
  }, []);
  useEffect(() => { card.current?.querySelector<HTMLElement>('.primary')?.focus(); }, [index]);
  useEffect(() => {
    if (step === undefined) return;
    const find = () => {
      const found = measure(step.target);
      setBox((previous) => (same(previous, found) ? previous : found));
    };
    find();
    document.querySelector(step.target)?.scrollIntoView({ block: 'nearest' });
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', find);
    return () => { observer.disconnect(); window.removeEventListener('resize', find); };
  }, [step]);

  if (step === undefined) return null;
  return (
    <div className="guide-tour" onKeyDown={(event) => {
      const onButton = event.target instanceof HTMLButtonElement;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); end(); }
      else if (event.key === 'ArrowRight' || (event.key === 'Enter' && !onButton)) { event.preventDefault(); next(); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); back(); }
      else if (event.key === 'Tab') {
        const buttons = [...(card.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
        const at = buttons.indexOf(document.activeElement as HTMLElement);
        event.preventDefault();
        buttons[(at + (event.shiftKey ? buttons.length - 1 : 1)) % buttons.length]?.focus();
      }
    }}>
      <div className={box === null ? 'guide-tour-scrim' : 'guide-tour-hole'} style={box ?? undefined} aria-hidden="true" />
      <div ref={card} className="guide-tour-card" role="dialog" aria-modal="true" aria-labelledby={titleId} style={cardStyle(box)}>
        <p className="signal-muted">{tour.name} · {index + 1} of {steps.length}</p>
        <h2 id={titleId}>{step.title}</h2>
        <p>{step.text}</p>
        <div className="guide-tour-actions">
          <button type="button" className="signal-quiet" disabled={index === 0} onClick={back}>Back</button>
          <span className="signal-muted"><kbd>Esc</kbd> to leave</span>
          <button type="button" className="signal-quiet" aria-label="Leave the tour" onClick={end}>✕</button>
          <button type="button" className="primary" onClick={next}>{last ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}
