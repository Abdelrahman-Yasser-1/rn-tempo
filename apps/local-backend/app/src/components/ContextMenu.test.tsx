import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ContextMenu } from './ContextMenu';
import type { MenuPosition } from './ContextMenu';

const selected = vi.fn();
function Harness() {
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  return <><button onClick={(event) => { setTrigger(event.currentTarget); setPosition({ x: 9999, y: 9999 }); }}>Open</button>
    <button>Outside</button><ContextMenu label="Actions" position={position} returnFocus={trigger} onClose={() => { setPosition(null); }} items={[
      { id: 'copy', label: 'Copy', shortcut: '⌘C', onSelect: selected },
      { id: 'sep', separator: true },
      { id: 'delete', label: 'Delete', disabledReason: 'Read only', danger: true, onSelect: selected },
      { id: 'move', label: 'Move', children: [{ id: 'folder', label: 'Folder', onSelect: selected }] },
      { id: 'paste', label: 'Paste', onSelect: selected },
    ]} /></>;
}

describe('ContextMenu', () => {
  it('AC-1: focuses, wraps, searches, activates, and restores focus', async () => {
    selected.mockClear();
    render(<Harness />);
    await userEvent.click(screen.getByText('Open'));
    expect(screen.getByRole('menuitem', { name: /Copy/ })).toHaveFocus();
    await userEvent.keyboard('[ArrowUp]');
    expect(screen.getByRole('menuitem', { name: 'Paste' })).toHaveFocus();
    await userEvent.keyboard('[Home]p[Enter]');
    expect(selected).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByText('Open')).toHaveFocus();
  });
  it('AC-2: navigates disabled items with a reason without executing them', async () => {
    selected.mockClear();
    render(<Harness />);
    await userEvent.click(screen.getByText('Open'));
    await userEvent.keyboard('[ArrowDown][Enter]');
    const disabled = screen.getByRole('menuitem', { name: /Delete/ });
    expect(disabled).toHaveFocus();
    expect(disabled).toHaveAccessibleDescription('Read only');
    expect(disabled).toHaveAttribute('aria-disabled', 'true');
    expect(selected).not.toHaveBeenCalled();
    await userEvent.keyboard('[Escape]');
    expect(screen.getByText('Open')).toHaveFocus();
  });
  it('AC-3: opens submenus by keyboard and pointer and returns to the parent', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByText('Open'));
    await userEvent.keyboard('m[ArrowRight]');
    expect(screen.getByRole('menuitem', { name: 'Folder' })).toHaveFocus();
    await userEvent.keyboard('[ArrowLeft]');
    expect(screen.getByRole('menuitem', { name: /Move/ })).toHaveFocus();
    await userEvent.click(screen.getByRole('menuitem', { name: /Move/ }));
    expect(screen.getByRole('menuitem', { name: 'Folder' })).toHaveFocus();
    await userEvent.keyboard('[Escape]');
    expect(screen.queryByRole('menu')).toBeNull();
  });
  it('AC-4: clamps to viewport, closes outside and traps Tab', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByText('Open'));
    const menu = screen.getByRole('menu');
    expect(Number.parseFloat(menu.style.left)).toBeLessThanOrEqual(innerWidth);
    expect(Number.parseFloat(menu.style.top)).toBeLessThanOrEqual(innerHeight);
    fireEvent.pointerDown(screen.getByText('Outside'));
    expect(screen.queryByRole('menu')).toBeNull();
    await userEvent.click(screen.getByText('Open'));
    await userEvent.tab({ shift: true });
    expect(screen.getByRole('menuitem', { name: 'Paste' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus();
    await userEvent.keyboard('[Escape]');
    expect(screen.getByText('Open')).toHaveFocus();
  });
});

it('AC-M23: UX-16 the click that opens a menu does not close it, when the menu commits during that click', async () => {
  // A browser can commit the menu while the opening click is still bubbling to document. Rendering inside a listener
  // on the way does the same here.
  const onClose = vi.fn();
  const opener = document.createElement('button');
  document.body.append(opener);
  opener.addEventListener('click', () => {
    render(<ContextMenu label="Actions" position={{ x: 0, y: 0 }} onClose={onClose} items={[{ id: 'a', label: 'A', onSelect: vi.fn() }]} />);
  });
  opener.click();
  expect(screen.getByRole('menu', { name: 'Actions' })).toBeInTheDocument();
  expect(onClose).not.toHaveBeenCalled();
  await new Promise((resolve) => setTimeout(resolve, 0));
  fireEvent.click(document.body);
  expect(onClose).toHaveBeenCalledOnce();
  opener.remove();
});
