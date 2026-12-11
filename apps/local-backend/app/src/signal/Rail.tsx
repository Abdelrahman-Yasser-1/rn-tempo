import type { KeyboardEvent } from 'react';
import { Icon } from './Icon';
import { RAIL, type RailId } from './places';

export type RailProps = Readonly<{
  current: RailId | null;
  onSelect: (id: RailId) => void;
  account?: Readonly<{ label: string; initials: string; onOpen: () => void }>;
}>;

/** The Night Yard rail (A1): the six places, always visible, with the account at its foot in team mode. */
export function Rail({ current, onSelect, account }: RailProps) {
  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = [
      ...(event.currentTarget.closest('nav')?.querySelectorAll<HTMLButtonElement>('.yard-rail-item') ?? []),
    ];
    const step = event.key === 'ArrowDown' ? 1 : -1;
    items[(items.indexOf(event.currentTarget) + step + items.length) % items.length]?.focus();
  }
  return (
    <nav className="yard-rail" aria-label="Places">
      {RAIL.map((item) => (
        <button
          key={item.id}
          type="button"
          className="yard-rail-item"
          aria-current={current === item.id ? 'page' : undefined}
          onClick={() => {
            onSelect(item.id);
          }}
          onKeyDown={keyDown}
        >
          <Icon name={item.icon} />
          <span>{item.label}</span>
        </button>
      ))}
      {account && (
        <button
          type="button"
          className="yard-avatar"
          aria-label={`Account: ${account.label}`}
          title={account.label}
          onClick={account.onOpen}
        >
          {account.initials}
        </button>
      )}
    </nav>
  );
}
