import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { CommandPalette, rankCommands } from './CommandPalette';
import { createRegistry } from './registry';
import { context, makeActions, projects } from './testFixtures';

const commands = createRegistry(makeActions(), projects);
describe('command palette', () => {
  it('AC-1 Search finds projects, sections and commands; commands-only excludes destinations', async () => {
    const props = { commands, context, onClose: vi.fn(), onRun: vi.fn() };
    const view = render(<CommandPalette {...props} mode="search" />);
    const input = screen.getByRole('combobox');
    expect(input).toHaveFocus();
    await userEvent.type(input, 'shop');
    expect(screen.getByRole('option', { name: /shop/ })).toBeInTheDocument();
    await userEvent.clear(input);
    await userEvent.type(input, 'endpoints');
    expect(screen.getByRole('option', { name: /Endpoints/ })).toBeInTheDocument();
    view.rerender(<CommandPalette {...props} mode="commands" />);
    expect(screen.queryByRole('option', { name: /Endpoints/ })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('No matching');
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
    fireEvent.change(input, { target: { value: 'theme' } });
    // Group names are searchable, but no command claims a fake theme action.
    fireEvent.change(input, { target: { value: 'toggle' } });
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(3);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input).toHaveAttribute('aria-activedescendant', options[1]?.id);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(run).toHaveBeenCalledWith('layout.drawer');
    expect(close).toHaveBeenCalledOnce();
    fireEvent.change(input, { target: { value: 'Send' } });
    expect(screen.getByRole('option', { name: 'Send' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('option', { name: 'Send' })).toHaveTextContent(
      'Available in a later release',
    );
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(run).toHaveBeenCalledTimes(1);
    expect(within(screen.getByRole('listbox')).getByText(/Ctrl\+↵|⌘↵/)).toBeInTheDocument();
    expect(rankCommands(commands, 'nprj')[0]?.id).toBe('project.new');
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
