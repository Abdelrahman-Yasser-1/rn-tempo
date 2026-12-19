import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';

import './context-menu.css';

export type MenuAction = Readonly<{
  id: string;
  label: string;
  shortcut?: string;
  disabledReason?: string;
  danger?: boolean;
  onSelect: () => void;
}>;
export type MenuItem = MenuAction | Readonly<{ id: string; separator: true }> |
  Readonly<{ id: string; label: string; children: readonly MenuAction[]; disabledReason?: string }>;
export type MenuPosition = Readonly<{ x: number; y: number }>;
export type ContextMenuProps = Readonly<{
  label: string;
  items: readonly MenuItem[];
  position: MenuPosition | null;
  onClose: () => void;
  returnFocus?: HTMLElement | null;
}>;

/** Call from contextmenu, Shift+F10/Menu, or a persistent menu button. */
export function menuPosition(element: HTMLElement): MenuPosition {
  const rect = element.getBoundingClientRect();
  return { x: rect.left, y: rect.bottom };
}

function MenuLevel({ label, items, position, onClose, onBack, onChoose }: Readonly<{
  label: string;
  items: readonly MenuItem[];
  position: MenuPosition;
  onClose: () => void;
  onBack?: () => void;
  onChoose: (action: MenuAction) => void;
}>) {
  const root = useRef<HTMLDivElement>(null);
  const prefix = useId();
  const [submenu, setSubmenu] = useState<Readonly<{ id: string; position: MenuPosition }> | null>(null);
  const search = useRef({ text: '', time: 0 });
  useLayoutEffect(() => {
    const menu = root.current;
    if (!menu) return;
    const rect = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(0, Math.min(position.x, window.innerWidth - rect.width))}px`;
    menu.style.top = `${Math.max(0, Math.min(position.y, window.innerHeight - rect.height))}px`;
    (menu.querySelector<HTMLElement>(':scope > [role="menuitem"]') ?? menu).focus();
  }, [position.x, position.y]);
  const buttons = () => [...(root.current?.querySelectorAll<HTMLButtonElement>(':scope > [role="menuitem"]') ?? [])];
  const openSubmenu = (id: string) => { setSubmenu({ id, position: positionForSubmenu(root.current, id, position) }); };
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target instanceof Element && event.target.closest('[role="menu"]') !== root.current) return;
    const entries = buttons();
    const index = entries.indexOf(document.activeElement as HTMLButtonElement);
    let next: number | undefined;
    switch (event.key) {
      case 'ArrowDown': next = (index + 1) % entries.length; break;
      case 'ArrowUp': next = (index - 1 + entries.length) % entries.length; break;
      case 'Home': next = 0; break;
      case 'End': next = entries.length - 1; break;
      case 'Escape': event.preventDefault(); event.stopPropagation(); onClose(); return;
      case 'Tab': next = (index + (event.shiftKey ? entries.length - 1 : 1)) % entries.length; break;
      case 'ArrowLeft': if (onBack) { event.preventDefault(); onBack(); } return;
      case 'ArrowRight': {
        const item = items.find((entry) => entry.id === entries[index]?.dataset.item);
        if (item && 'children' in item && !item.disabledReason) { event.preventDefault(); openSubmenu(item.id); }
        return;
      }
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && event.key !== ' ') {
          const now = event.timeStamp;
          const previous = now - search.current.time < 700 ? search.current.text : '';
          const value = previous + event.key.toLocaleLowerCase();
          search.current = { text: value, time: now };
          const needle = value === (value[0] ?? '').repeat(value.length) ? value[0] : value;
          for (let offset = 1; offset <= entries.length; offset++) {
            const candidate = (index + offset) % entries.length;
            if (entries[candidate]?.dataset.label?.startsWith(needle ?? '')) { next = candidate; break; }
          }
        }
    }
    if (next !== undefined) { event.preventDefault(); entries[next]?.focus(); }
  }
  return <div className="md-context-menu" role="menu" aria-label={label} tabIndex={-1} ref={root} onKeyDown={keyDown}>
    {items.map((item) => {
      if ('separator' in item) return <div key={item.id} role="separator" className="md-menu-separator" />;
      const nested = 'children' in item;
      const open = nested && submenu?.id === item.id;
      const description = `${prefix}-${item.id}-reason`;
      return <button key={item.id} type="button" role="menuitem" tabIndex={-1}
        aria-label={item.label} data-item={item.id} data-label={item.label.toLocaleLowerCase()}
        className={'danger' in item && item.danger ? 'md-menu-danger' : undefined}
        aria-disabled={Boolean(item.disabledReason)} aria-describedby={item.disabledReason ? description : undefined}
        aria-haspopup={nested ? 'menu' : undefined} aria-expanded={nested ? open : undefined}
        title={item.disabledReason}
        onFocus={() => { if (!open) setSubmenu(null); }}
        onClick={() => { if (item.disabledReason) return; if (nested) openSubmenu(item.id); else onChoose(item); }}>
        <span>{item.label}</span>
        {'shortcut' in item && item.shortcut && <kbd>{item.shortcut}</kbd>}
        {nested && <span aria-hidden="true">›</span>}
        {item.disabledReason && <span id={description} role="tooltip" className="md-menu-reason">{item.disabledReason}</span>}
      </button>;
    })}
    {items.map((item) => 'children' in item && submenu?.id === item.id && <MenuLevel key={item.id}
      label={item.label} items={item.children} position={submenu.position}
      onClose={onClose} onChoose={onChoose} onBack={() => {
        setSubmenu(null);
        buttons().find((button) => button.dataset.item === item.id)?.focus();
      }} />)}
  </div>;
}

function positionForSubmenu(root: HTMLElement | null, id: string, fallback: MenuPosition): MenuPosition {
  const button = [...(root?.querySelectorAll<HTMLElement>(':scope > [role="menuitem"]') ?? [])].find((item) => item.dataset.item === id);
  const rect = button?.getBoundingClientRect();
  return rect ? { x: rect.right, y: rect.top } : fallback;
}

export function ContextMenu({ label, items, position, onClose, returnFocus }: ContextMenuProps) {
  // A keyed child gives each opening a fresh navigation state.
  return position ? <OpenMenu label={label} items={items} position={position} onClose={onClose} returnFocus={returnFocus} /> : null;
}

function OpenMenu({ label, items, position, onClose, returnFocus }: ContextMenuProps & Readonly<{ position: MenuPosition }>) {
  const container = useRef<HTMLDivElement>(null);
  const [previous] = useState(() => returnFocus ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null));
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const element = container.current;
    const outside = (event: PointerEvent | MouseEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) closeRef.current();
    };
    const close = () => { closeRef.current(); };
    // A browser can commit the menu while the click that opened it is still bubbling to document, so the outside
    // listeners start on the next task; otherwise that same click closes the menu at once.
    const listen = window.setTimeout(() => {
      document.addEventListener('pointerdown', outside);
      document.addEventListener('click', outside);
    }, 0);
    window.addEventListener('resize', close);
    return () => {
      window.clearTimeout(listen);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('click', outside);
      window.removeEventListener('resize', close);
      if (previous?.isConnected && (element?.contains(document.activeElement) || document.activeElement === document.body)) previous.focus();
    };
  }, [previous]);
  return createPortal(<div ref={container}><MenuLevel label={label} items={items} position={position} onClose={onClose}
    onChoose={(action) => { onClose(); action.onSelect(); }} /></div>, document.body);
}
