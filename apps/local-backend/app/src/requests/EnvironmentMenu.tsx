import { useEffect, useId, useRef, useState } from 'react';

import type { RunnerEnvironment } from '../api/admin-api.gen';
import { shortcutLabel } from '../commands/registry';

/** The command's shortcut (⌘E, Ctrl+E on Windows and Linux); `commands/registry.ts` owns the key. */
export const ENVIRONMENT_SHORTCUT = { key: 'E' } as const;

const OPEN_EVENT = 'mockyard:open-environment-menu';
let pending = false;

/**
 * Asks the Requests toolbar to open its environment menu. The command may run before Requests has mounted (it opens
 * Requests first), so the request is kept until a menu takes it.
 */
export function requestEnvironmentMenu(): void {
  pending = true;
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/**
 * The environment, in the Requests toolbar (UX-15): a button with the active name that opens a small menu to pick another
 * or to manage them. It used to sit in the list column, where it crowded the saved requests.
 */
export function EnvironmentMenu({
  environments,
  active,
  problems,
  onPick,
  onManage,
}: Readonly<{
  environments: readonly RunnerEnvironment[];
  active: string;
  problems: readonly { name: string; message: string }[];
  onPick: (name: string) => void;
  onManage?: () => void;
}>) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const take = () => {
      if (!pending) return;
      pending = false;
      setOpen(true);
    };
    take();
    window.addEventListener(OPEN_EVENT, take);
    return () => {
      window.removeEventListener(OPEN_EVENT, take);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('button[aria-pressed="true"], ul button')?.focus();
    const onPointer = (event: MouseEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('mousedown', onPointer);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <div
      className="runner-env-menu"
      ref={root}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="ghost runner-env-trigger"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={`Environment (${shortcutLabel(ENVIRONMENT_SHORTCUT)})`}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span className="runner-env-dot" aria-hidden="true" />
        <span>{`Environment: ${active}`}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div id={id} className="runner-env-pop" role="group" aria-label="Environment menu">
          <ul className="runner-environments" aria-label="Environments">
            {environments.map((item) => (
              <li key={item.name}>
                <button
                  type="button"
                  aria-pressed={item.name === active}
                  onClick={() => {
                    onPick(item.name);
                    close();
                  }}
                >
                  <span className="runner-env-dot" aria-hidden="true" />
                  <span>{item.name}</span>
                  {item.name === active && <span className="runner-count">active</span>}
                </button>
              </li>
            ))}
          </ul>
          {onManage !== undefined && (
            <button
              type="button"
              className="runner-manage"
              onClick={() => {
                setOpen(false);
                onManage();
              }}
            >
              Manage environments
            </button>
          )}
          {problems.length > 0 && (
            <p className="runner-muted">
              Could not read {problems.map((problem) => `environments/${problem.name}.json`).join(', ')}.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
