import { useRef, useState, type KeyboardEvent } from 'react';

import type { BackendStatus } from '../api/types';
import { Popover } from '../components/Popover';
import { NetworkLine } from './NetworkLine';
import { BackendState, backendPort, STATE_WORD } from './BackendState';

export type BackendSwitcherProps = Readonly<{
  backend: BackendStatus;
  backends: readonly BackendStatus[];
  /** Opens the chosen backend; the window keeps the place it is in (UX-1). */
  onSwitch: (path: string) => void;
}>;

/**
 * The backend crumb in the title bar (UX-1). Inside a backend there is no Backends column: the crumb opens this list of
 * backends, with the same state shapes and ports as Home's column, and ↑, ↓ and ↵ move through it.
 */
export function BackendSwitcher({ backend, backends, onSwitch }: BackendSwitcherProps) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const choose = (path: string) => {
    setOpen(false);
    if (path !== backend.path) onSwitch(path);
  };
  function keyDown(event: KeyboardEvent<HTMLDivElement>, path: string) {
    const options = [
      ...(event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="option"]') ??
        []),
    ];
    const index = options.indexOf(event.currentTarget);
    const move = (target: HTMLElement | undefined) => {
      event.preventDefault();
      target?.focus();
    };
    if (event.key === 'ArrowDown') move(options[(index + 1) % options.length]);
    else if (event.key === 'ArrowUp') move(options[(index - 1 + options.length) % options.length]);
    else if (event.key === 'Home') move(options[0]);
    else if (event.key === 'End') move(options.at(-1));
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(path);
    }
  }
  return (
    <>
      <button
        type="button"
        ref={anchor}
        className="yard-crumb yard-switch"
        aria-label={`Switch backend: ${backend.name}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Switch backend"
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <BackendState state={backend.state} />
        <span>{backend.name}</span>
        <span className="yard-switch-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      <Popover
        open={open}
        anchorRef={anchor}
        label="Switch backend"
        onClose={() => {
          setOpen(false);
        }}
      >
        <div className="yard-switcher" role="listbox" aria-label="Backends">
          {backends.map((row) => {
            const port = backendPort(row);
            const current = row.path === backend.path;
            return (
              <div
                key={row.path}
                role="option"
                aria-selected={current}
                aria-label={`${row.name}, ${STATE_WORD[row.state]}${port === null ? '' : `, port ${String(port)}`}`}
                tabIndex={current ? 0 : -1}
                className="yard-switcher-row"
                onClick={() => {
                  choose(row.path);
                }}
                onKeyDown={(event) => {
                  keyDown(event, row.path);
                }}
              >
                <BackendState state={row.state} />
                <span className="signal-grow">{row.name}</span>
                {port !== null && <code className="yard-port">:{port}</code>}
                <NetworkLine backend={row} />
              </div>
            );
          })}
        </div>
      </Popover>
    </>
  );
}
