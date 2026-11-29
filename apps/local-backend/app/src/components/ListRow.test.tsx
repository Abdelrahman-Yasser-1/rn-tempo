import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ContextMenu } from './ContextMenu';
import { ListBox, ListRow, SelectionBar } from './ListRow';
import type { RowMenuRequest } from './ListRow';
import { emptySelection, selectItem, useSelection } from './useSelection';

const ids = ['Alpha', 'Beta', 'Gamma', 'Delta'];
const action = vi.fn();
function Harness() {
  const [value, onChange] = useState(emptySelection);
  const [menu, setMenu] = useState<RowMenuRequest | null>(null);
  const selection = useSelection({ ids, value, onChange });
  return <><ListBox label="Rows" ids={ids}>{ids.map((id) => <ListRow key={id} id={id} title={id} subtitle={`${id} subtitle`}
    status={<span>Ready</span>} menuLabel={`Actions for ${id}`} selection={selection} onMenu={setMenu} />)}</ListBox>
    <SelectionBar selected={selection.selected} label="Selection" countLabel={(count) => `${count} selected`} clearLabel="Clear"
      onClear={selection.clear} actions={[{ id: 'copy', label: 'Copy', onSelect: action }]} />
    <ContextMenu label="Row actions" position={menu?.position ?? null} returnFocus={menu?.returnFocus} onClose={() => { setMenu(null); }}
      items={[{ id: 'copy', label: 'Copy', onSelect: () => { action(menu?.selected); } }]} />
  </>;
}
const row = (name: string) => screen.getByRole('option', { name });
const selectedNames = () => screen.getAllByRole('option', { selected: true }).map((item) => item.querySelector('.md-row-copy > span')?.textContent);

describe('Selection and ListRow', () => {
  it('AC-1: single, modifier toggle and anchored range selection drive the bar', async () => {
    action.mockClear();
    render(<Harness />);
    expect(row('Alpha')).toHaveAttribute('tabindex', '0');
    expect(screen.queryByRole('group', { name: 'Selection' })).toBeNull();
    await userEvent.click(row('Alpha'));
    fireEvent.click(row('Gamma'), { ctrlKey: true });
    expect(selectedNames()).toEqual(['Alpha', 'Gamma']);
    expect(screen.getByRole('status')).toHaveTextContent('2 selected');
    fireEvent.click(row('Delta'), { shiftKey: true });
    expect(selectedNames()).toEqual(['Gamma', 'Delta']);
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(action).toHaveBeenLastCalledWith(['Gamma', 'Delta']);
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryByRole('option', { selected: true })).toBeNull();
  });
  it('AC-2: arrows, range extension/contraction, Home/End, Space and Escape keep roving focus', async () => {
    render(<Harness />);
    await userEvent.click(row('Beta'));
    await userEvent.keyboard('{Shift>}[ArrowDown][ArrowDown][ArrowUp]{/Shift}');
    expect(selectedNames()).toEqual(['Beta', 'Gamma']);
    expect(row('Gamma')).toHaveFocus();
    await userEvent.keyboard('[Home]');
    expect(selectedNames()).toEqual(['Alpha']);
    await userEvent.keyboard('[End]');
    expect(row('Delta')).toHaveFocus();
    expect(selectedNames()).toEqual(['Delta']);
    await userEvent.keyboard(' ');
    expect(row('Delta')).toHaveAttribute('aria-selected', 'false');
    await userEvent.keyboard('[ArrowUp][Escape]');
    expect(screen.queryByRole('option', { selected: true })).toBeNull();
    expect(row('Gamma')).toHaveFocus();
    expect(screen.getAllByRole('option').filter((item) => item.tabIndex === 0)).toHaveLength(1);
  });
  it('AC-3: all menu triggers use the current selection and return focus', async () => {
    action.mockClear();
    render(<Harness />);
    await userEvent.click(row('Alpha'));
    fireEvent.click(row('Beta'), { metaKey: true });
    fireEvent.contextMenu(row('Beta'), { clientX: 20, clientY: 30 });
    await userEvent.click(screen.getByRole('menuitem', { name: 'Copy' }));
    expect(action).toHaveBeenLastCalledWith(['Alpha', 'Beta']);
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Gamma' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Copy' }));
    expect(action).toHaveBeenLastCalledWith(['Gamma']);
    expect(screen.getByRole('button', { name: 'Actions for Gamma' })).toHaveFocus();
    row('Delta').focus();
    fireEvent.keyDown(row('Delta'), { key: 'F10', shiftKey: true });
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await userEvent.keyboard('[Escape]');
    expect(row('Delta')).toHaveFocus();
    fireEvent.keyDown(row('Delta'), { key: 'ContextMenu' });
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });
  it('AC-4: stale IDs cannot enter a range and modifier toggles are independent', () => {
    const first = selectItem(ids, emptySelection, 'Alpha');
    expect(selectItem(ids, first, 'Alpha', { metaKey: true }).selected).toEqual([]);
    const stale = { selected: ['missing'], focused: 'missing', anchor: 'missing' };
    expect(selectItem(ids, stale, 'Gamma', { shiftKey: true }).selected).toEqual(['Gamma']);
    expect(selectItem(ids, first, 'missing')).toBe(first);
  });
});
