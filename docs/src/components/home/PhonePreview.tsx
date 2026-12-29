'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

import { looks, phones, picture, screens } from '@/lib/home';
import type { LookId, PhoneId, ScreenId } from '@/lib/home';
import { useCalm, useSeen } from './use-motion';

type ChoiceProps<Id extends string> = Readonly<{
  title: string;
  options: readonly Readonly<{ id: Id; label: string }>[];
  value: Id;
  onChange: (id: Id) => void;
}>;

function Choice<Id extends string>({ title, options, value, onChange }: ChoiceProps<Id>) {
  return (
    <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <legend className="float-left w-16 text-(--on-hero)">{title}</legend>
      <div className="flex rounded-full bg-(--hero-from) p-1">
        {options.map((option) => (
          <label
            key={option.id}
            className="relative cursor-pointer rounded-full px-4 py-1.5 font-medium text-(--on-hero) transition-colors has-checked:bg-(--spark) has-checked:text-(--hero-to) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--on-hero)"
          >
            <input
              type="radio"
              name={title}
              value={option.id}
              checked={option.id === value}
              onChange={() => {
                onChange(option.id);
              }}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const labelOf = (options: readonly Readonly<{ id: string; label: string }>[], id: string) =>
  options.find((option) => option.id === id)?.label ?? id;

type View = Readonly<{ screen: ScreenId; phone: PhoneId; look: LookId }>;

/** What the phone shows by itself, once. Each step changes one choice, so a reader sees what that choice does. */
const round: readonly View[] = [
  { screen: 'home', phone: 'ios', look: 'light' },
  { screen: 'home', phone: 'ios', look: 'dark' },
  { screen: 'home', phone: 'ios', look: 'arabic' },
  { screen: 'home', phone: 'android', look: 'arabic' },
  { screen: 'items', phone: 'android', look: 'arabic' },
  { screen: 'items', phone: 'android', look: 'light' },
];
const STEP_MS = 2400;

const pictureOf = ({ screen, phone, look }: View) => picture(screen, phone, look);

/** One phone with real screenshots of the app. The reader chooses the screen, the phone and the look. */
export function PhonePreview() {
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box);
  const calm = useCalm();
  const [step, setStep] = useState(0);
  const [chosen, setChosen] = useState<View | null>(null);
  const [before, setBefore] = useState<View | null>(null);
  const view = chosen ?? round[step] ?? round[0];

  const playing = seen && !calm && chosen === null && step < round.length - 1;
  useEffect(() => {
    const next = round[step + 1];
    if (!playing || next === undefined) return undefined;
    let left = false;
    // The next picture is ready before it is shown, also on a slow network.
    const ready = new window.Image();
    ready.src = pictureOf(next);
    const timer = setTimeout(() => {
      void ready
        .decode()
        .catch(() => undefined)
        .then(() => {
          if (left) return;
          setBefore(round[step] ?? null);
          setStep(step + 1);
        });
    }, STEP_MS);
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [playing, step]);

  if (view === undefined) return null;
  const choose = (change: Partial<View>) => {
    setBefore(view);
    setChosen({ ...view, ...change });
  };
  const screenshot =
    'h-[599px] w-[282px] rounded-[2.6rem] border-6 lg:h-[697px] lg:w-[328px] lg:rounded-[3rem] border-black bg-black object-cover object-top';

  return (
    <div className="contents">
      <div className="grid gap-3 text-sm lg:col-start-1 lg:row-start-2 lg:self-start">
        <Choice
          title="Screen"
          options={screens}
          value={view.screen}
          onChange={(screen) => {
            choose({ screen });
          }}
        />
        <Choice
          title="Phone"
          options={phones}
          value={view.phone}
          onChange={(phone) => {
            choose({ phone });
          }}
        />
        <Choice
          title="Look"
          options={looks}
          value={view.look}
          onChange={(look) => {
            choose({ look });
          }}
        />
        {!calm && (
          <button
            type="button"
            onClick={() => {
              if (playing) {
                setChosen(view);
                return;
              }
              setBefore(view);
              setChosen(null);
              setStep(0);
            }}
            className="mt-1 justify-self-start rounded-full py-1.5 font-medium text-(--on-hero) underline decoration-(--spark) underline-offset-4 hover:text-(--on-hero) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--on-hero)"
          >
            {playing ? 'Stop' : 'Show me around'}
          </button>
        )}
      </div>
      <div
        ref={box}
        className="relative justify-self-center lg:col-start-2 lg:row-span-2 lg:row-start-1"
      >
        {/* The slant of the logo, behind the phone. */}
        <div
          aria-hidden
          className="slant absolute -inset-x-6 inset-y-10 -skew-x-[21deg] bg-(--accent)/40 dark:bg-(--accent)/20 sm:-inset-x-20"
        />
        {before !== null && (
          <Image
            src={pictureOf(before)}
            alt=""
            width={328}
            height={697}
            unoptimized
            className={`absolute inset-0 ${screenshot}`}
          />
        )}
        <Image
          key={pictureOf(view)}
          src={pictureOf(view)}
          alt={`The screen ${labelOf(screens, view.screen)} of the app, ${labelOf(looks, view.look)}, on ${labelOf(phones, view.phone)}`}
          width={328}
          height={697}
          unoptimized
          priority
          className={`relative ${screenshot} ${before === null ? '' : view.look === 'arabic' ? 'wipe-from-right' : 'wipe-from-left'}`}
        />
      </div>
    </div>
  );
}
