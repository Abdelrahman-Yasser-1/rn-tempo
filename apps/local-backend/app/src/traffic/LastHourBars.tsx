import { useRef, useState, type KeyboardEvent } from 'react';

import { clock, lastHourLine, type LastHour } from './traffic';

const count = (n: number, word: string): string => `${String(n)} ${word}${n === 1 ? '' : 's'}`;

/**
 * The last-hour line: one bar per minute, errors stacked in red. A bar is a button that filters the list to its
 * minute, pressed again to show every minute. The bars are one tab stop; the arrow keys, Home and End move along them.
 */
export function LastHourBars({ hour, minute, onMinute }: Readonly<{ hour: LastHour; minute: number | null; onMinute: (start: number | null) => void }>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const picked = hour.bars.findIndex((bar) => bar.start === minute);
  const [focus, setFocus] = useState<number | null>(null);
  const stop = focus ?? (picked >= 0 ? picked : hour.bars.length - 1);
  const max = Math.max(1, ...hour.bars.map((bar) => bar.total));

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const last = hour.bars.length - 1;
    const next =
      event.key === 'ArrowRight' ? Math.min(last, index + 1) : event.key === 'ArrowLeft' ? Math.max(0, index - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? last : null;
    if (next === null) return;
    event.preventDefault();
    setFocus(next);
    refs.current[next]?.focus();
  };

  return (
    <section className="traffic-hour" aria-label="Last hour">
      <div className="traffic-hour-head">
        <span className="traffic-label">Last hour · requests per minute</span>
        <span className="traffic-mono traffic-muted">{lastHourLine(hour)}</span>
      </div>
      <div className="traffic-bars" role="group" aria-label="Requests per minute">
        {hour.bars.map((bar, index) => (
          <button
            key={bar.start}
            ref={(element) => {
              refs.current[index] = element;
            }}
            type="button"
            className="traffic-bar"
            tabIndex={index === stop ? 0 : -1}
            aria-pressed={bar.start === minute}
            aria-label={`${clock(bar.start)}, ${count(bar.total, 'request')}, ${count(bar.errors, 'error')}`}
            onClick={() => {
              onMinute(bar.start === minute ? null : bar.start);
            }}
            onFocus={() => {
              setFocus(index);
            }}
            onKeyDown={(event) => {
              onKeyDown(event, index);
            }}
          >
            <span className="traffic-bar-fill" style={{ height: `${String(Math.max(bar.total === 0 ? 0 : 6, (bar.total / max) * 100))}%` }}>
              {bar.errors === 0 ? null : <span className="traffic-bar-errors" style={{ height: `${String((bar.errors / bar.total) * 100)}%` }} />}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
