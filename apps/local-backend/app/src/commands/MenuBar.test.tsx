import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MenuBar } from './MenuBar';
import { buildMenu } from './menu';
import { createRegistry } from './registry';
import { context, makeActions, projects } from './testFixtures';

const model = buildMenu(createRegistry(makeActions(), projects), context);
describe('web menu bar', () => {
  it('AC-1 opens registry actions from the keyboard, runs enabled items and restores focus', async () => {
    const run = vi.fn();
    render(<MenuBar model={model} onRun={run} />);
    const file = screen.getByRole('menuitem', { name: 'File' });
    file.focus();
    fireEvent.keyDown(file, { key: 'ArrowDown' });
    const create = screen.getByRole('menuitem', { name: 'New project' });
    expect(create).toHaveFocus();
    await userEvent.click(create);
    expect(run).toHaveBeenCalledWith('project.new');
    expect(file).toHaveFocus();
    expect(screen.queryByRole('menu')).toBeNull();
  });
  it('AC-2 exposes disabled reasons, appearance children and top-level arrow navigation', async () => {
    const run = vi.fn();
    render(<MenuBar model={model} onRun={run} />);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Request' }));
    const send = screen.getByRole('menuitem', { name: 'Send' });
    expect(send).toHaveAttribute('aria-disabled', 'true');
    expect(send).toHaveAccessibleDescription('Available in a later release');
    await userEvent.click(send);
    expect(run).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    const view = screen.getByRole('menuitem', { name: 'View' });
    await userEvent.click(view);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Appearance' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'System' }));
    expect(run).toHaveBeenCalledWith('theme.system');
    view.focus();
    fireEvent.keyDown(view, { key: 'ArrowRight' });
    expect(screen.getByRole('menuitem', { name: 'Backend' })).toHaveFocus();
  });
});
