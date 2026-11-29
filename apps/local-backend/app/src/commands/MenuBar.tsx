import { useRef, useState } from 'react';
import { ContextMenu, menuPosition } from '../components';
import type { MenuItem, MenuPosition } from '../components';
import type { MenuEntry, MenuModel } from './menu';

export function MenuBar({
  model,
  onRun,
}: Readonly<{ model: MenuModel; onRun: (id: string) => void }>) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<Readonly<{
    id: string;
    position: MenuPosition;
    anchor: HTMLElement;
  }> | null>(null);
  const [active, setActive] = useState(0);
  const choose = (entry: MenuEntry): MenuItem => ({
    id: entry.id,
    label: entry.title,
    shortcut: entry.shortcut,
    disabledReason: entry.disabledReason,
    ...(entry.children
      ? {
          children: entry.children.map((child) => ({
            id: child.id,
            label: child.title,
            shortcut: child.shortcut,
            disabledReason: child.disabledReason,
            onSelect: () => {
              onRun(child.id);
            },
          })),
        }
      : {
          onSelect: () => {
            onRun(entry.id);
          },
        }),
  });
  const openMenu = (index: number) => {
    const entry = model[index];
    const button = root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')[index];
    if (entry && button) {
      setActive(index);
      setOpen({ id: entry.id, position: menuPosition(button), anchor: button });
    }
  };
  return (
    <div
      className="commands-menubar"
      role="menubar"
      aria-label="Application menu"
      ref={root}
      onKeyDown={(event) => {
        if (event.defaultPrevented) return;
        if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
          event.preventDefault();
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? model.length - 1
                : (active + (event.key === 'ArrowRight' ? 1 : model.length - 1)) % model.length;
          setActive(next);
          if (open) openMenu(next);
          else
            root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')[next]?.focus();
        }
      }}
    >
      {model.map((entry, index) => (
        <button
          type="button"
          role="menuitem"
          key={entry.id}
          tabIndex={active === index ? 0 : -1}
          aria-haspopup="menu"
          aria-expanded={open?.id === entry.id}
          onFocus={() => {
            setActive(index);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              openMenu(index);
            }
          }}
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
          onClick={(event) => {
            event.stopPropagation();
            if (open?.id === entry.id) setOpen(null);
            else openMenu(index);
          }}
        >
          {entry.title}
        </button>
      ))}
      {open && (
        <ContextMenu
          key={open.id}
          label={model.find((entry) => entry.id === open.id)?.title ?? ''}
          items={(model.find((entry) => entry.id === open.id)?.children ?? []).map(choose)}
          position={open.position}
          returnFocus={open.anchor}
          onClose={() => {
            setOpen(null);
          }}
        />
      )}
    </div>
  );
}
