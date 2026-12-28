'use client';

import { useEffect, useRef, useState } from 'react';

import type { CodePart } from '@/lib/modules';
import { useCalm, useSeen } from './use-motion';

type ModuleSwitchesProps = Readonly<{
  /** The code of the template, split at the lines of its modules. */
  parts: readonly CodePart[];
  file: string;
}>;

const FIRST_LOOK_MS = 1400;

/** Real lines of the template. Switch a module off and its lines go, as they do when the command runs. */
export function ModuleSwitches({ parts, file }: ModuleSwitchesProps) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box);
  const calm = useCalm();
  const modules = [...new Set(parts.flatMap((part) => part.module ?? []))];
  const [out, setOut] = useState<readonly string[]>([]);
  const [touched, setTouched] = useState(false);
  const first = modules.find((name) => name === 'app-lock');

  // One module goes by itself, once, so that a reader sees what the switches do.
  useEffect(() => {
    if (!seen || calm || touched || first === undefined) return undefined;
    const timer = setTimeout(() => {
      setOut([first]);
    }, FIRST_LOOK_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [seen, calm, touched, first]);

  return (
    <div ref={box} className="overflow-hidden rounded-2xl bg-[#092a1e] text-[#f3fcf6]">
      <div className="grid lg:grid-cols-[17rem_1fr]">
        <fieldset className="p-5 sm:p-7">
          <legend className="float-left mb-3 w-full font-semibold">Modules in the project</legend>
          <div className="clear-both grid gap-1 sm:max-lg:grid-cols-2">
            {modules.map((name) => (
              <label
                key={name}
                className="flex cursor-pointer items-center justify-between gap-4 rounded-lg py-2 text-base has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#f3fcf6]"
              >
                {name}
                <input
                  type="checkbox"
                  role="switch"
                  checked={!out.includes(name)}
                  onChange={(event) => {
                    setTouched(true);
                    setOut(
                      event.target.checked ? out.filter((one) => one !== name) : [...out, name],
                    );
                  }}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className="h-7 w-12 shrink-0 rounded-full bg-[#2c5a45] p-1 transition-colors after:block after:size-5 after:rounded-full after:bg-[#f3fcf6] after:transition-transform after:duration-200 peer-checked:bg-[#f5bd02] peer-checked:after:translate-x-5 peer-checked:after:bg-[#092a1e] motion-reduce:after:transition-none"
                />
              </label>
            ))}
          </div>
        </fieldset>
        <div className="min-h-[29rem] min-w-0 overflow-x-auto bg-[#061d15] p-5 font-mono text-[13px] leading-6 sm:p-7">
          <p className="mb-4 font-sans text-sm text-[#b8eacb]">{file}</p>
          {parts.map(({ module, lines }) => {
            const gone = module !== null && out.includes(module);
            return (
              <div
                key={lines[0]}
                aria-hidden={gone}
                className={`grid w-max min-w-full transition-[grid-template-rows,opacity,background-color] duration-500 ease-in-out motion-reduce:transition-none ${gone ? 'grid-rows-[0fr] bg-[#f5bd02]/40 opacity-0' : `grid-rows-[1fr] ${module === null ? '' : 'my-1'}`}`}
              >
                <pre
                  className={`min-h-0 overflow-hidden border-l-2 pl-3 ${module === null ? 'border-transparent' : 'border-[#f5bd02]'}`}
                >
                  {lines.map((line) => {
                    const [, name = '', rest = line] = /^(\w+)(: .*)$/.exec(line) ?? [];
                    return (
                      <span key={line} className="block">
                        <span className="font-semibold text-[#8fe0b0]">{name}</span>
                        {rest}
                      </span>
                    );
                  })}
                </pre>
              </div>
            );
          })}
        </div>
      </div>
      <p
        aria-live="polite"
        className="min-h-[4.5rem] border-t border-[#2c5a45] px-5 py-4 font-mono text-sm wrap-anywhere sm:px-7"
      >
        {out.length === 0 ? (
          <span className="font-sans text-[#b8eacb]">
            Switch a module off to see its command and which lines go.
          </span>
        ) : (
          <>yarn tempo feature remove {out.join(',')}</>
        )}
      </p>
    </div>
  );
}
