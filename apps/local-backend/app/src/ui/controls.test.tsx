import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Checkbox, FilePicker, MenuButton, RadioGroup, Switch } from './controls';

const css = readFileSync(join(__dirname, 'controls.css'), 'utf8');
const rule = (selector: string) => new RegExp(`${selector.replace(/[.[\]']/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

describe('the Night Yard controls', () => {
  it('AC-M6: the switch keeps 30 by 17 whatever the flex direction of its row', () => {
    render(<Switch checked={false} onChange={vi.fn()} label="HTTPS" />);
    expect(screen.getByRole('switch', { name: 'HTTPS' })).toHaveClass('md-switch');
    const sizing = rule('.md-switch');
    expect(sizing).toMatch(/flex:\s*none/);
    expect(sizing).toMatch(/width:\s*30px/);
    expect(sizing).toMatch(/height:\s*17px/);
    expect(sizing).toMatch(/align-self:\s*flex-start/);
    // The old column-flex bug set the height through `flex: 0 0 30px`; nothing may bring it back.
    expect(css).not.toMatch(/flex:\s*0 0 30px/);
  });

  it('a switch toggles on click and with the keyboard, and shows its state', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<Switch checked={false} onChange={onChange} label="HTTPS" />);
    const control = screen.getByRole('switch', { name: 'HTTPS' });
    expect(control).not.toBeChecked();
    await userEvent.click(control);
    expect(onChange).toHaveBeenLastCalledWith(true);
    rerender(<Switch checked onChange={onChange} label="HTTPS" />);
    expect(control).toBeChecked();
    control.focus();
    await userEvent.keyboard(' ');
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it('a checkbox is a real checkbox with the design class', async () => {
    const onChange = vi.fn();
    render(<Checkbox aria-label="On" checked={false} onChange={onChange} />);
    const box = screen.getByRole('checkbox', { name: 'On' });
    expect(box).toHaveClass('md-check');
    await userEvent.click(box);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('radio cards show a label and a description, and move with the arrow keys', async () => {
    const onChange = vi.fn();
    render(
      <RadioGroup
        name="mode"
        label="Mode"
        value="a"
        onChange={onChange}
        options={[{ value: 'a', label: 'Alpha', description: 'The first.' }, { value: 'b', label: 'Beta', description: 'The second.' }]}
      />,
    );
    expect(screen.getByRole('radiogroup', { name: 'Mode' })).toBeInTheDocument();
    const alpha = screen.getByRole('radio', { name: 'Alpha' });
    expect(alpha).toBeChecked();
    expect(alpha).toHaveAccessibleDescription('The first.');
    alpha.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('a segmented group marks the chosen segment', () => {
    render(<RadioGroup variant="segmented" name="v" label="View" value="y" onChange={vi.fn()} options={[{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }]} />);
    expect(screen.getByRole('radio', { name: 'Y' })).toBeChecked();
    expect(screen.getByText('Y').closest('label')).toHaveClass('on');
  });

  it('AC-M5: clicking anywhere in a segment selects it, and the arrow keys move between segments', async () => {
    const onChange = vi.fn();
    render(<RadioGroup variant="segmented" name="v2" label="View" value="x" onChange={onChange} options={[{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }]} />);
    // The native radio covers the whole segment (not a 13px corner), so a click on the segment lands on it.
    expect(/\.md-seg-input\s*\{[^}]*position:\s*absolute[^}]*inset:\s*0/.test(css)).toBe(true);
    const segment = screen.getByText('Y').closest('label');
    expect(segment).not.toBeNull();
    await userEvent.click(segment as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith('y');
    onChange.mockClear();
    screen.getByRole('radio', { name: 'X' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('y');
  });

  it('a file picker shows the file name, or "Choose file…" when there is none', async () => {
    const onPick = vi.fn();
    const onClear = vi.fn();
    const { rerender } = render(<FilePicker label="Cover" fileName={null} onPick={onPick} onClear={onClear} />);
    await userEvent.click(screen.getByRole('button', { name: 'Choose file…' }));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
    rerender(<FilePicker label="Cover" fileName="shirt.png" onPick={onPick} onClear={onClear} />);
    expect(screen.getByRole('button', { name: 'shirt.png' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('a menu button opens a menu and runs the chosen action', async () => {
    const onSelect = vi.fn();
    render(<MenuButton label="Export" items={[{ id: 'one', label: 'First' }, { id: 'two', label: 'Second' }]} onSelect={onSelect} />);
    const button = screen.getByRole('button', { name: 'Export' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Second' }));
    expect(onSelect).toHaveBeenCalledWith('two');
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
