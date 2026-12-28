'use client';

import Image from 'next/image';
import { useState } from 'react';

import { looks, phones, picture, screens } from '@/lib/home';
import type { LookId, PhoneId, ScreenId } from '@/lib/home';

type ChoiceProps<Id extends string> = Readonly<{
  title: string;
  options: readonly Readonly<{ id: Id; label: string }>[];
  value: Id;
  onChange: (id: Id) => void;
}>;

function Choice<Id extends string>({ title, options, value, onChange }: ChoiceProps<Id>) {
  return (
    <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <legend className="float-left w-16 text-[#b8eacb]">{title}</legend>
      <div className="flex rounded-full bg-[#104631] p-1">
        {options.map((option) => (
          <label
            key={option.id}
            className="relative cursor-pointer rounded-full px-4 py-1.5 font-medium text-[#f3fcf6] transition-colors has-checked:bg-[#f5bd02] has-checked:text-[#092a1e] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#f3fcf6]"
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

/** One phone with real screenshots of the app. The reader chooses the screen, the phone and the look. */
export function PhonePreview() {
  const [screen, setScreen] = useState<ScreenId>('settings');
  const [phone, setPhone] = useState<PhoneId>('ios');
  const [look, setLook] = useState<LookId>('light');

  return (
    <div className="contents">
      <div className="grid gap-3 text-sm lg:col-start-1 lg:row-start-2 lg:self-start">
        <Choice title="Screen" options={screens} value={screen} onChange={setScreen} />
        <Choice title="Phone" options={phones} value={phone} onChange={setPhone} />
        <Choice title="Look" options={looks} value={look} onChange={setLook} />
      </div>
      <div className="relative justify-self-center lg:col-start-2 lg:row-span-2 lg:row-start-1">
        {/* The slant of the logo, behind the phone. */}
        <div
          aria-hidden
          className="absolute -inset-x-6 inset-y-10 -skew-x-[21deg] bg-[#104631] sm:-inset-x-20"
        />
        <Image
          src={picture(screen, phone, look)}
          alt={`The screen ${labelOf(screens, screen)} of the app, ${labelOf(looks, look)}, on ${labelOf(phones, phone)}`}
          width={282}
          height={599}
          unoptimized
          priority
          className="relative h-[599px] w-[282px] rounded-[2.6rem] border-6 border-black bg-black object-cover object-top"
        />
      </div>
    </div>
  );
}
