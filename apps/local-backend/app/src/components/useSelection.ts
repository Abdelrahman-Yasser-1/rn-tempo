import type { KeyboardEvent, MouseEvent } from 'react';

export type SelectionState = Readonly<{
  selected: readonly string[];
  focused: string | null;
  anchor: string | null;
}>;
export const emptySelection: SelectionState = { selected: [], focused: null, anchor: null };
type Modifiers = Readonly<{ shiftKey?: boolean; metaKey?: boolean; ctrlKey?: boolean }>;

/** Pure transition model. Stale IDs are discarded when the visible order changes. */
export function selectItem(ids: readonly string[], state: SelectionState, id: string, modifiers: Modifiers = {}): SelectionState {
  if (!ids.includes(id)) return state;
  const selected = state.selected.filter((key) => ids.includes(key));
  const anchor = state.anchor && ids.includes(state.anchor) ? state.anchor : (state.focused && ids.includes(state.focused) ? state.focused : id);
  if (modifiers.shiftKey) {
    const start = ids.indexOf(anchor);
    const end = ids.indexOf(id);
    const range = ids.slice(Math.min(start, end), Math.max(start, end) + 1);
    return { focused: id, anchor, selected: modifiers.metaKey || modifiers.ctrlKey ? [...new Set([...selected, ...range])] : range };
  }
  if (modifiers.metaKey || modifiers.ctrlKey) {
    return { focused: id, anchor: id, selected: selected.includes(id) ? selected.filter((key) => key !== id) : [...selected, id] };
  }
  return { selected: [id], focused: id, anchor: id };
}

export function useSelection({ ids, value, onChange }: Readonly<{
  ids: readonly string[];
  value: SelectionState;
  onChange: (value: SelectionState) => void;
}>) {
  const selected = value.selected.filter((id) => ids.includes(id));
  const focused = value.focused && ids.includes(value.focused) ? value.focused : ids[0] ?? null;
  const select = (id: string, modifiers: Modifiers = {}) => {
    const next = selectItem(ids, value, id, modifiers);
    onChange(next);
    return next.selected;
  };
  return {
    selected,
    focused,
    clear: () => { onChange({ selected: [], focused, anchor: null }); },
    select,
    /** Context actions keep an existing multi-selection; an unselected row replaces it. */
    forContext: (id: string) => selected.includes(id) ? selected : select(id),
    rowProps: (id: string) => ({
      'aria-selected': selected.includes(id),
      tabIndex: focused === id ? 0 : -1,
      onFocus: () => { if (value.focused !== id) onChange({ ...value, selected, focused: id }); },
      onClick: (event: MouseEvent<HTMLElement>) => { event.currentTarget.focus(); select(id, event); },
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        let target: string | undefined;
        const index = ids.indexOf(id);
        switch (event.key) {
          case 'ArrowDown': target = ids[Math.min(ids.length - 1, index + 1)]; break;
          case 'ArrowUp': target = ids[Math.max(0, index - 1)]; break;
          case 'Home': target = ids[0]; break;
          case 'End': target = ids.at(-1); break;
          case 'Escape': event.preventDefault(); onChange({ selected: [], focused: id, anchor: null }); return;
          case ' ': event.preventDefault(); select(id, { ctrlKey: true }); return;
          default: return;
        }
        event.preventDefault();
        if (target) {
          const list = event.currentTarget.closest('[data-md-selection-list]');
          [...(list?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])].find((row) => row.dataset.selectionId === target)?.focus();
          if ((event.ctrlKey || event.metaKey) && !event.shiftKey) onChange({ ...value, selected, focused: target });
          else select(target, event);
        }
      },
    }),
  };
}
export type SelectionModel = ReturnType<typeof useSelection>;
