'use client';

import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { useCalm, useSeen } from '../home/use-motion';

type FlowProps = Readonly<{
  /** What the steps are, for a screen reader. */
  label: string;
  steps: readonly Readonly<{ title: string; text: string }>[];
}>;

const STEP_MS = 1100;

/** Steps that happen one after the other. They light up in turn, once, when they come into view. All the words are always there. */
export function Flow({ label, steps }: FlowProps) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box);
  const calm = useCalm();
  const [at, setAt] = useState(0);
  const last = steps.length - 1;

  useEffect(() => {
    if (!seen || calm || at >= last) return undefined;
    const timer = setTimeout(() => {
      setAt(at + 1);
    }, STEP_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [seen, calm, at, last]);

  const reached = calm ? last : at;
  return (
    <div ref={box} className="not-prose my-8 rounded-2xl border bg-fd-card p-5 sm:p-7">
      <ol aria-label={label} className="grid gap-x-5 md:auto-cols-fr md:grid-flow-col">
        {steps.map(({ title, text }, index) => (
          <li key={title} className="relative pb-7 pl-9 last:pb-0 md:pt-9 md:pb-0 md:pl-0">
            {index < last && (
              <span
                aria-hidden
                className="absolute top-3 bottom-[-0.75rem] left-[0.6875rem] w-0.5 overflow-hidden bg-fd-border md:top-[0.6875rem] md:right-[-1.25rem] md:bottom-auto md:left-0 md:h-0.5 md:w-auto"
              >
                <span
                  className={`absolute inset-0 origin-top bg-fd-primary transition-transform duration-700 motion-reduce:transition-none md:origin-left ${index < reached ? 'scale-100' : 'max-md:scale-y-0 md:scale-x-0'}`}
                />
              </span>
            )}
            <span
              aria-hidden
              className={`absolute top-0.5 left-0 size-6 rounded-full border-2 transition-all duration-300 motion-reduce:transition-none md:top-0 ${index <= reached ? 'border-fd-primary bg-fd-primary' : 'border-fd-border bg-fd-card'}`}
            >
              {index === reached && !calm && seen && <span className="ripple" />}
            </span>
            <p className="font-semibold">{title}</p>
            <p className="mt-1 text-sm text-fd-muted-foreground">{text}</p>
          </li>
        ))}
      </ol>
      {!calm && (
        <button
          type="button"
          onClick={() => {
            setAt(0);
          }}
          className={`mt-5 inline-flex items-center gap-2 rounded-md text-sm font-medium text-fd-muted-foreground transition-opacity hover:text-fd-foreground ${at === last ? '' : 'invisible opacity-0'}`}
        >
          <RotateCcw aria-hidden className="size-3.5" />
          Play again
        </button>
      )}
    </div>
  );
}
