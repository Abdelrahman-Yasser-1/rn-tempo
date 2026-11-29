import { createContext, useContext, useId } from 'react';
import type { ReactNode } from 'react';

import { menuPosition } from './ContextMenu';
import type { MenuAction, MenuPosition } from './ContextMenu';
import type { SelectionModel } from './useSelection';
import './selection.css';

const ListId = createContext<string | null>(null);
const optionId = (group: string, id: string) => `${group}:${encodeURIComponent(id)}`;

export type RowMenuRequest = Readonly<{ id: string; selected: readonly string[]; position: MenuPosition; returnFocus: HTMLElement }>;

/** Use inside ListBox. The menu button is a sibling of the option,
 * so its button semantics are not flattened by role=option. */
export function ListRow({ id, title, subtitle, icon, status, selection, menuLabel, onMenu, selectionMenu = false }: Readonly<{
  id: string;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  status?: ReactNode;
  selection: SelectionModel;
  menuLabel: string;
  /** Sidebar actions are available for the selected or keyboard-focused row. */
  selectionMenu?: boolean;
  onMenu: (request: RowMenuRequest) => void;
}>) {
  const group = useContext(ListId);
  const fallback = useId();
  const titleId = useId();
  const subtitleId = useId();
  const row = selection.rowProps(id);
  function open(element: HTMLElement, position: MenuPosition) {
    onMenu({ id, position, selected: selection.forContext(id), returnFocus: element });
  }
  return <div className="md-list-row" role="presentation" data-selected={row['aria-selected']}>
    <div role="option" id={optionId(group ?? fallback, id)} aria-labelledby={titleId} aria-describedby={subtitle ? subtitleId : undefined} data-selection-id={id} {...row}
      onContextMenu={(event) => { event.preventDefault(); event.currentTarget.focus(); open(event.currentTarget, { x: event.clientX, y: event.clientY }); }}
      onKeyDown={(event) => {
        if ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu') {
          event.preventDefault(); open(event.currentTarget, menuPosition(event.currentTarget));
        } else row.onKeyDown(event);
      }}>
      {icon && <span className="md-row-icon" aria-hidden="true">{icon}</span>}
      <span className="md-row-copy"><span id={titleId}>{title}</span>{subtitle && <small id={subtitleId}>{subtitle}</small>}</span>
      {status && <span className="md-row-status">{status}</span>}
    </div>
    <button hidden={selectionMenu && !row['aria-selected'] && selection.focused !== id} className="md-row-menu" type="button" aria-label={menuLabel} aria-haspopup="menu"
      onClick={(event) => { open(event.currentTarget, menuPosition(event.currentTarget)); }}
      onContextMenu={(event) => { event.preventDefault(); open(event.currentTarget, { x: event.clientX, y: event.clientY }); }}
      onKeyDown={(event) => { if ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu') { event.preventDefault(); open(event.currentTarget, menuPosition(event.currentTarget)); } }}>
      <span aria-hidden="true">⋯</span>
    </button>
  </div>;
}

export function ListBox({ label, ids, children }: Readonly<{ label: string; ids: readonly string[]; children: ReactNode }>) {
  const group = useId();
  return <ListId value={group}><div className="md-listbox" data-md-selection-list>
    <div role="listbox" aria-label={label} aria-multiselectable="true" aria-owns={ids.map((id) => optionId(group, id)).join(' ')} />
    {children}
  </div></ListId>;
}

export type SelectionAction = Readonly<{
  id: string;
  label: string;
  disabledReason?: string;
  danger?: boolean;
  onSelect: (selected: readonly string[]) => void;
}>;
/** Reuse the exact selection actions in row context menus. */
export function selectionMenuItems(actions: readonly SelectionAction[], selected: readonly string[]): readonly MenuAction[] {
  return actions.map((action) => ({ ...action, onSelect: () => { action.onSelect(selected); } }));
}

export function SelectionBar({ selected, countLabel, label, clearLabel, onClear, actions }: Readonly<{
  selected: readonly string[];
  countLabel: (count: number) => string;
  label: string;
  clearLabel: string;
  onClear: () => void;
  actions: readonly SelectionAction[];
}>) {
  const prefix = useId();
  if (selected.length < 2) return null;
  return <div className="md-selection-bar" role="group" aria-label={label}>
    <span role="status">{countLabel(selected.length)}</span>
    {actions.map((action) => <button key={action.id} type="button" aria-disabled={Boolean(action.disabledReason)}
      title={action.disabledReason} aria-label={action.label} aria-describedby={action.disabledReason ? `${prefix}-${action.id}` : undefined}
      className={action.danger ? 'md-selection-danger' : undefined}
      onClick={() => { if (!action.disabledReason) action.onSelect(selected); }}>{action.label}
      {action.disabledReason && <span className="md-selection-reason" id={`${prefix}-${action.id}`} role="tooltip">{action.disabledReason}</span>}
    </button>)}
    <button type="button" onClick={onClear}>{clearLabel}</button>
  </div>;
}
