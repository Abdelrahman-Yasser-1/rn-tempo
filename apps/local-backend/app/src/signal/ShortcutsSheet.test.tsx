import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { createRegistry, shortcutLabel } from '../commands/registry';
import { context, makeActions, projects } from '../commands/testFixtures';
import { ShortcutsSheet } from './ShortcutsSheet';

it('AC-5 lists every registry shortcut in its group, including menu aliases', () => {
  const commands = createRegistry(makeActions(), projects, context);
  render(<ShortcutsSheet commands={commands} onClose={vi.fn()} />);
  const sheet = screen.getByRole('dialog', { name: 'Keyboard shortcuts' });
  for (const command of commands.filter((entry) => entry.shortcut || entry.menuShortcut)) {
    const group = within(sheet).getByRole('region', { name: command.group });
    const description = within(group).getByText(command.title);
    const keys = description.previousElementSibling;
    for (const shortcut of [command.shortcut, command.menuShortcut])
      if (shortcut) expect(keys).toHaveTextContent(shortcutLabel(shortcut));
  }
  expect(within(sheet).getByText('Ctrl+/')).toBeInTheDocument();
  expect(within(sheet).getByText('Delete (asks first)')).toBeInTheDocument();
  expect(within(sheet).queryByText(/Help for this screen/)).not.toBeInTheDocument();
});

it('AC-5 wraps focus in the sheet and supports the close button', async () => {
  const close = vi.fn();
  render(<ShortcutsSheet commands={createRegistry(makeActions(), projects, context)} onClose={close} />);
  const button = screen.getByRole('button', { name: 'Close' });
  expect(button).toHaveTextContent('✕');
  expect(button.parentElement).toContainElement(screen.getByRole('heading', { name: 'Keyboard shortcuts' }));
  await userEvent.tab();
  expect(button).toHaveFocus();
  await userEvent.tab({ shift: true });
  expect(button).toHaveFocus();
  fireEvent.click(button);
  expect(close).toHaveBeenCalledOnce();
});
