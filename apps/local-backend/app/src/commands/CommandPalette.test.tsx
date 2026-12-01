import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { CommandPalette, rankCommands } from './CommandPalette';
import { createRegistry } from './registry';
import { context, makeActions, projects } from './testFixtures';

const commands = createRegistry(makeActions(), projects, context);
describe('command palette', () => {
  it('AC-1 Search finds backends and places in both palette modes', async () => {
    const props = { commands, context, onClose: vi.fn(), onRun: vi.fn() };
    const view = render(<CommandPalette {...props} mode="search" />);
    const input = screen.getByRole('combobox');
    expect(input).toHaveFocus();
    await userEvent.type(input, 'shop');
    expect(screen.getByRole('option', { name: 'Open shop' })).toBeInTheDocument();
    await userEvent.clear(input);
    await userEvent.type(input, 'endpoints');
    expect(screen.getByRole('option', { name: /Endpoints/ })).toBeInTheDocument();
    view.rerender(<CommandPalette {...props} mode="commands" />);
    expect(screen.getByRole('option', { name: /Endpoints/ })).toBeInTheDocument();
  });
  it('AC-2 supports ranking, active descendants, arrow navigation, disabled reasons and Enter', () => {
    const run = vi.fn();
    const close = vi.fn();
    render(
      <CommandPalette
        commands={commands}
        context={context}
        mode="commands"
        onClose={close}
        onRun={run}
      />,
    );
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Restart' } });
    const restart = screen.getByRole('option', { name: 'Restart shop' });
    expect(restart).toHaveAttribute('aria-disabled', 'true');
    expect(restart).toHaveTextContent('Start a backend');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(run).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'Open' } });
    const options = screen.getAllByRole('option');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input).toHaveAttribute('aria-activedescendant', options[1]?.id);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(run).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(rankCommands(commands, 'nw bck')[0]?.id).toBe('backend:new');
  });
  it('AC-3 Escape closes and restores focus; Tab and focus cannot leave the modal', async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button
            onClick={() => {
              setOpen(true);
            }}
          >
            Open
          </button>
          {open && (
            <CommandPalette
              mode="commands"
              commands={commands}
              context={context}
              onRun={vi.fn()}
              onClose={() => {
                setOpen(false);
              }}
            />
          )}
        </>
      );
    }
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open' });
    await userEvent.click(trigger);
    const input = screen.getByRole('combobox');
    await userEvent.tab();
    expect(input).toHaveFocus();
    trigger.focus();
    expect(input).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveFocus();
  });
});
