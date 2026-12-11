import { describe, expect, it } from 'vitest';
import { buildMenu, menuCommandIds, type MenuModel } from './menu';
import { rankCommands } from './CommandPalette';
import { createRegistry, disabledReason, executeCommand } from './registry';
import { context, makeActions, projects } from './testFixtures';

describe('Signal commands', () => {
  it('AC-1 exposes exactly the built Signal commands and unique shortcuts', () => {
    const commands = createRegistry(makeActions(), projects, context);
    expect(commands.map((c) => c.id).sort()).toEqual(
      [
        'go:home',
        'go:mocks',
        'go:content',
        'go:traffic',
        'go:settings',
        'view:toggle-sidebar',
        'backend:start-stop',
        'backend:restart',
        'backend:connect',
        'backend:copy-address',
        'backend:show-in-finder',
        'backend:stop-all',
        'backend:new',
        'backend:open-folder',
        'app:search',
        'app:shortcuts',
        'app:help',
        'docs',
        'app:appearance:system',
        'app:appearance:light',
        'app:appearance:dark',
        'open:/work/shop',
        ...[
          'about',
          'hide',
          'quit',
          'undo',
          'redo',
          'cut',
          'copy',
          'paste',
          'selectAll',
          'minimize',
          'maximize',
        ].map((r) => `native.${r}`),
      ].sort(),
    );
    const shortcuts = commands.filter((c) => c.shortcut).map((c) => JSON.stringify(c.shortcut));
    expect(new Set(shortcuts).size).toBe(shortcuts.length);
    expect(commands.some((c) => c.id.startsWith('section:') || /later/i.test(c.title))).toBe(false);
  });
  it('AC-2 menu and palette expose identical non-role ids and the Backend order', () => {
    const commands = createRegistry(makeActions(), projects, context);
    const ids = (model: MenuModel): string[] =>
      model.flatMap((e) => (e.children ? ids(e.children) : e.role ? [] : [e.id]));
    expect(ids(buildMenu(commands, context)).sort()).toEqual(
      rankCommands(
        commands.filter((c) => !c.nativeRole),
        '',
      )
        .map((c) => c.id)
        .sort(),
    );
    expect(buildMenu(commands, context).map((e) => e.id)).toEqual([
      'app',
      'File',
      'Edit',
      'View',
      'Backend',
      'Window',
      'Help',
    ]);
    expect(
      buildMenu(commands, context)
        .find((e) => e.id === 'Backend')
        ?.children?.map((e) => e.id),
    ).toEqual([
      'backend:start-stop',
      'backend:restart',
      'backend:connect',
      'backend:copy-address',
      'backend:show-in-finder',
      'go:settings',
    ]);
    expect(
      buildMenu(commands, context)
        .find((e) => e.id === 'Backend')
        ?.children?.at(-1)?.accelerator,
    ).toBe('CmdOrCtrl+,');
  });
  it('AC-2 native Settings alias leaves Command 5 owned by the keyboard handler', () => {
    const commands = createRegistry(makeActions(), projects, context);
    const owned = menuCommandIds(buildMenu(commands, context), commands);
    expect(owned.has('go:settings')).toBe(false);
    expect(owned.has('go:content')).toBe(true);
  });
  it('AC-3 execution rechecks permissions, pending actions and dialog ownership', async () => {
    const actions = makeActions();
    const commands = createRegistry(actions, projects, context);
    for (const patch of [
      { hasProject: false },
      { canManage: false },
      { busy: true },
      { starting: true },
      { modalOpen: true },
    ]) {
      expect(await executeCommand(commands, 'backend:start-stop', { ...context, ...patch })).toBe(
        false,
      );
    }
    expect(await executeCommand(commands, 'backend:start-stop', context)).toBe(true);
    expect(actions.start).toHaveBeenCalledOnce();
    const running = { ...context, running: true };
    const live = createRegistry(actions, projects, running);
    expect(live.find((c) => c.id === 'backend:start-stop')?.title).toBe('Stop shop');
    await executeCommand(live, 'backend:start-stop', running);
    expect(actions.stop).toHaveBeenCalledOnce();
    expect(await executeCommand(commands, 'backend:restart', context)).toBe(false);
    expect(await executeCommand(commands, 'backend:show-in-finder', context)).toBe(false);
    expect(await executeCommand(commands, 'go:settings', { ...context, availablePlaces: [] })).toBe(
      false,
    );
    for (const c of commands)
      if (!c.when({ ...context, hasProject: false }))
        expect(disabledReason(c, { ...context, hasProject: false })).toBeTruthy();
  });
  it('AC-4 stop all remains accessible from Home and every action dispatches', async () => {
    const actions = makeActions();
    const live = { ...context, running: true, desktop: true, anyRunning: true };
    const commands = createRegistry(actions, projects, live);
    expect(
      await executeCommand(commands, 'backend:stop-all', {
        ...live,
        hasProject: false,
        canManage: false,
      }),
    ).toBe(true);
    for (const [id, action] of [
      ['backend:restart', actions.restart],
      ['backend:connect', actions.connect],
      ['backend:copy-address', actions.copyAddress],
      ['backend:show-in-finder', actions.reveal],
      ['go:home', actions.home],
      ['app:search', actions.search],
    ] as const) {
      expect(await executeCommand(commands, id, live)).toBe(true);
      expect(action).toHaveBeenCalledOnce();
    }
    await executeCommand(commands, 'go:content', live);
    expect(actions.place).toHaveBeenCalledWith('content');
    await executeCommand(commands, 'open:/work/shop', live);
    expect(actions.activate).toHaveBeenCalledWith('/work/shop');
  });
});
