import { describe, expect, it } from 'vitest';
import { buildMenu } from './menu';
import { createRegistry, disabledReason, executeCommand, shortcutLabel } from './registry';
import { context, makeActions, projects } from './testFixtures';

describe('shared command registry', () => {
  it('AC-1 rechecks project state, permission, pending actions and modal ownership on execution', async () => {
    const actions = makeActions();
    const commands = createRegistry(actions, projects);
    for (const patch of [
      { canManage: false },
      { running: true },
      { busy: true },
      { hasProject: false },
      { starting: true },
      { modalOpen: true },
    ]) {
      expect(await executeCommand(commands, 'project.start', { ...context, ...patch })).toBe(false);
    }
    expect(actions.start).not.toHaveBeenCalled();
    expect(await executeCommand(commands, 'project.start', context)).toBe(true);
    expect(actions.start).toHaveBeenCalledOnce();
    expect(await executeCommand(commands, 'project.stop', context)).toBe(false);
    expect(await executeCommand(commands, 'project.stop', { ...context, running: true })).toBe(
      true,
    );
    expect(actions.stop).toHaveBeenCalledOnce();
    expect(
      await executeCommand(commands, 'tab.close', { ...context, activeProject: 'studio://home' }),
    ).toBe(false);
    expect(await executeCommand(commands, 'project.new', { ...context, canCreate: false })).toBe(
      false,
    );
  });
  it('AC-2 all nine positions activate their ordered open tab and missing positions cannot run', async () => {
    const actions = makeActions();
    const many = Array.from({ length: 9 }, (_, i) => ({ path: `/p/${i}`, name: String(i) }));
    const commands = createRegistry(actions, many);
    for (let i = 0; i < 9; i++) {
      await executeCommand(commands, `project.switch.${i + 1}`, {
        ...context,
        projects: many.map((p) => p.path),
      });
      expect(actions.activate).toHaveBeenLastCalledWith(`/p/${i}`);
    }
    expect(await executeCommand(commands, 'project.switch.9', context)).toBe(false);
  });
  it('AC-3 exposes honest reasons and never runs future, native or missing actions', async () => {
    const commands = createRegistry(makeActions(), projects);
    const send = commands.find((c) => c.id === 'request.send');
    expect(send && disabledReason(send, context)).toBe('Available in a later release');
    expect(await executeCommand(commands, 'request.send', context)).toBe(false);
    expect(await executeCommand(commands, 'native.quit', { ...context, desktop: true })).toBe(
      false,
    );
    expect(await executeCommand(commands, 'missing', context)).toBe(false);
    const docs = commands.find((c) => c.id === 'docs');
    expect(docs && disabledReason(docs, { ...context, hasDocs: false })).toMatch(/unavailable/);
    expect(await executeCommand(commands, 'docs', { ...context, running: true })).toBe(true);
    expect(new Set(commands.map((c) => c.id)).size).toBe(commands.length);
  });
  it('AC-4 derives matching web labels and native accelerators with live disabled states', () => {
    const commands = createRegistry(makeActions(), projects);
    const stopped = buildMenu(commands, context);
    const running = buildMenu(commands, { ...context, running: true });
    const start = stopped
      .find((entry) => entry.id === 'Backend')
      ?.children?.find((entry) => entry.id === 'project.start');
    expect(start).toMatchObject({ enabled: true, accelerator: 'CmdOrCtrl+r' });
    expect(
      running
        .find((entry) => entry.id === 'Backend')
        ?.children?.find((entry) => entry.id === 'project.start')?.enabled,
    ).toBe(false);
    expect(shortcutLabel({ key: 'p', shift: true }, true)).toBe('⇧⌘P');
    expect(shortcutLabel({ key: 'b', alt: true }, false)).toBe('Ctrl+Alt+B');
    expect(stopped.map((entry) => entry.id)).toEqual([
      'app',
      'File',
      'Edit',
      'View',
      'Backend',
      'Request',
      'Window',
      'Help',
    ]);
    expect(
      stopped
        .find((entry) => entry.id === 'View')
        ?.children?.find((entry) => entry.title === 'Appearance')?.children,
    ).toHaveLength(3);
  });
});
