import { useEffect, useRef, useState } from 'react';
import type { DragEvent, ReactNode } from 'react';

import { ContextMenu, menuPosition } from './ContextMenu';
import type { MenuItem, MenuPosition } from './ContextMenu';
import './tabs.css';

export type TabItem = Readonly<{
  id: string;
  title: string;
  icon?: ReactNode;
  preview?: boolean;
  dirty?: boolean;
  running?: boolean;
  pinned?: boolean;
}>;
export type TabLabels = Readonly<{
  list: string;
  more: string;
  close: (title: string) => string;
  menu: (title: string) => string;
  closeTab: string;
  closeShortcut?: string;
  closeOthers: string;
  closeAll: string;
  pin: string;
  unpin: string;
  pinnedReason: string;
  running: string;
  unsaved: string;
}>;
export type TabsProps = Readonly<{
  id: string;
  variant: 'project' | 'editor';
  tabs: readonly TabItem[];
  activeId: string | null;
  labels: TabLabels;
  onActivate: (id: string) => void;
  onClose: (ids: readonly string[]) => void;
  onPin: (id: string, pinned: boolean) => void;
  onMakePermanent: (id: string) => void;
  onReorder: (ids: readonly string[]) => void;
}>;

export function tabWiring(group: string, id: string) {
  const suffix = `${encodeURIComponent(group)}:${encodeURIComponent(id)}`;
  return { tabId: `md-tab-${suffix}`, panelId: `md-panel-${suffix}` };
}
/** Apply to the controlled tab model when the editor reports an edit. */
export function editedTab(tab: TabItem): TabItem { return { ...tab, dirty: true, preview: false }; }

export function TabPanel({ groupId, tabId, active, children, onEdit }: Readonly<{
  groupId: string;
  tabId: string;
  active: boolean;
  children: ReactNode;
  onEdit?: () => void;
}>) {
  const wiring = tabWiring(groupId, tabId);
  return <div id={wiring.panelId} role="tabpanel" aria-labelledby={wiring.tabId} hidden={!active}
    tabIndex={0} className="md-tab-panel" onInputCapture={onEdit}>{children}</div>;
}

type OpenMenu = Readonly<{ target: string; overflow?: boolean; position: MenuPosition; trigger: HTMLElement }>;

export function Tabs({ id, variant, tabs, activeId, labels, onActivate, onClose, onPin, onMakePermanent, onReorder }: TabsProps) {
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<string | null>(null);
  const promoted = useRef(new Set<string>());
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [overflow, setOverflow] = useState(false);
  const active = tabs.find((tab) => tab.id === activeId);
  const focusId = active?.id ?? tabs[0]?.id;

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const measure = () => { setOverflow(element.scrollWidth > element.clientWidth); };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, [tabs]);
  useEffect(() => {
    if (!activeId) return;
    const element = document.getElementById(tabWiring(id, activeId).tabId);
    if (typeof element?.scrollIntoView === 'function') element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [id, activeId, tabs]);
  useEffect(() => {
    const current = new Set(tabs.filter((tab) => tab.preview && tab.dirty).map((tab) => tab.id));
    for (const tab of tabs) {
      if (current.has(tab.id) && !promoted.current.has(tab.id)) onMakePermanent(tab.id);
    }
    promoted.current = current;
  }, [tabs, onMakePermanent]);
  useEffect(() => {
    const close = (event: globalThis.KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'w' || event.altKey || !active) return;
      const focused = document.activeElement;
      const panel = document.getElementById(tabWiring(id, active.id).panelId);
      if (!root.current?.contains(focused) && !panel?.contains(focused)) return;
      event.preventDefault();
      if (!active.pinned) onClose([active.id]);
    };
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('keydown', close); };
  }, [active, id, onClose]);

  function activate(target: string) {
    onActivate(target);
    document.getElementById(tabWiring(id, target).tabId)?.focus();
  }
  function reorder(source: string, target: string) {
    const sourceIndex = tabs.findIndex((tab) => tab.id === source);
    const targetIndex = tabs.findIndex((tab) => tab.id === target);
    if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return;
    const order = tabs.map((tab) => tab.id);
    order.splice(sourceIndex, 1);
    order.splice(targetIndex, 0, source);
    onReorder(order);
  }
  function drop(event: DragEvent, target: string) {
    event.preventDefault();
    const source = drag.current;
    drag.current = null;
    if (source) reorder(source, target);
  }
  function open(target: string, trigger: HTMLElement, position: MenuPosition) {
    onActivate(target);
    setMenu({ target, trigger, position });
  }
  const target = menu?.overflow ? undefined : tabs.find((tab) => tab.id === menu?.target);
  const closable = tabs.filter((tab) => !tab.pinned).map((tab) => tab.id);
  const items: readonly MenuItem[] = target ? [
    { id: 'close', label: labels.closeTab, shortcut: labels.closeShortcut, disabledReason: target.pinned ? labels.pinnedReason : undefined, onSelect: () => { onClose([target.id]); } },
    { id: 'others', label: labels.closeOthers, onSelect: () => { onClose(closable.filter((key) => key !== target.id)); } },
    { id: 'all', label: labels.closeAll, onSelect: () => { onClose(closable); } },
    { id: 'separator', separator: true },
    { id: 'pin', label: target.pinned ? labels.unpin : labels.pin, onSelect: () => { onPin(target.id, !target.pinned); if (target.preview) onMakePermanent(target.id); } },
  ] : tabs.map((tab) => ({ id: tab.id, label: tab.title, onSelect: () => { activate(tab.id); } }));
  return <div ref={root} className={`md-tabs md-tabs-${variant}`}>
    <div role="tablist" aria-label={labels.list} aria-orientation="horizontal" aria-owns={tabs.map((tab) => tabWiring(id, tab.id).tabId).join(' ')} />
    <div className="md-tab-scroll" ref={scroller}>
      {tabs.map((tab, index) => {
        const wiring = tabWiring(id, tab.id);
        return <div className="md-tab-wrap" role="presentation" key={tab.id} data-active={tab.id === activeId}>
          <button type="button" role="tab" id={wiring.tabId} aria-controls={wiring.panelId}
            aria-selected={tab.id === activeId} tabIndex={tab.id === focusId ? 0 : -1}
            className="md-tab" data-preview={Boolean(tab.preview && !tab.dirty)} draggable
            onClick={() => { onActivate(tab.id); }} onDoubleClick={() => { if (tab.preview) onMakePermanent(tab.id); }}
            onAuxClick={(event) => { if (event.button === 1) { event.preventDefault(); if (!tab.pinned) onClose([tab.id]); } }}
            onMouseDown={(event) => { if (event.button === 1) event.preventDefault(); }}
            onContextMenu={(event) => { event.preventDefault(); open(tab.id, event.currentTarget, { x: event.clientX, y: event.clientY }); }}
            onKeyDown={(event) => {
              if ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu') { event.preventDefault(); open(tab.id, event.currentTarget, menuPosition(event.currentTarget)); return; }
              const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
              if (event.altKey && direction) { event.preventDefault(); const neighbor = tabs[index + direction]; if (neighbor) reorder(tab.id, neighbor.id); return; }
              const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1) : direction ? tabs[(index + direction + tabs.length) % tabs.length] : undefined;
              if (next) { event.preventDefault(); activate(next.id); }
            }}
            onDragStart={(event) => { drag.current = tab.id; event.dataTransfer.setData('text/plain', tab.id); event.dataTransfer.effectAllowed = 'move'; }}
            onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }}
            onDrop={(event) => { drop(event, tab.id); }} onDragEnd={() => { drag.current = null; }}>
            {tab.icon}
            {variant === 'project' && tab.running && <span className="md-tab-running" role="img" aria-label={labels.running} />}
            <span className="md-tab-title">{tab.title}</span>
            {tab.dirty && <span className="md-tab-unsaved" role="img" aria-label={labels.unsaved} />}
          </button>
          {!tab.pinned && <button type="button" className="md-tab-close" aria-label={labels.close(tab.title)}
            onClick={() => { onClose([tab.id]); }}><span aria-hidden="true">×</span></button>}
        </div>;
      })}
    </div>
    {overflow && <button type="button" className="md-tabs-more" aria-label={labels.more} aria-haspopup="menu" aria-expanded={Boolean(menu?.overflow)}
      onClick={(event) => { setMenu({ target: '', overflow: true, trigger: event.currentTarget, position: menuPosition(event.currentTarget) }); }}><span aria-hidden="true">⌄</span></button>}
    <ContextMenu label={target ? labels.menu(target.title) : labels.more} items={items} position={menu?.position ?? null}
      returnFocus={menu?.trigger} onClose={() => { setMenu(null); }} />
  </div>;
}
