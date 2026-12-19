import { describe, expect, it } from 'vitest';
import { buildMenu, menuCommandIds, type MenuModel } from './menu';
import { rankCommands } from './CommandPalette';
import {
  createRegistry,
  disabledReason,
  executeCommand,
  platformOf,
  revealTitle,
  SHORTCUTS,
  shortcutLabel,
  type Platform,
} from './registry';
import { RAIL, type RailId } from '../yard/places';
import { context, makeActions, projects } from './testFixtures';

describe('Signal commands', () => {
  it('AC-1 exposes exactly the built Signal commands and unique shortcuts', () => {
    const commands = createRegistry(makeActions(), projects, context);
    expect(commands.map((c) => c.id).sort()).toEqual(
      [
        'go:home',
        'go:mocks',
        'go:runner',
        'go:content',
        'go:traffic',
        'go:settings',
        'go:agents',
        'go:share',
        'view:toggle-sidebar',
        'requests:environment',
        'backend:start-stop',
        'backend:restart',
        'backend:connect',
        'backend:share',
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
      'backend:share',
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
  it('AC-M15: ⌘1 to ⌘6 follow the rail order, and Agents and Share are in the View menu and the palette', async () => {
    const actions = makeActions();
    const commands = createRegistry(actions, projects, context);
    const ids: Record<RailId, string> = { home: 'go:home', requests: 'go:runner', mocks: 'go:mocks', content: 'go:content', agents: 'go:agents', share: 'go:share' };
    expect(RAIL.map((item) => commands.find((c) => c.id === ids[item.id])?.shortcut?.key)).toEqual(['1', '2', '3', '4', '5', '6']);
    const view = buildMenu(commands, context).find((e) => e.id === 'View')?.children?.map((e) => e.id) ?? [];
    const railInMenu = view.filter((id) => Object.values(ids).includes(id));
    expect(railInMenu).toEqual(RAIL.map((item) => ids[item.id]));
    const palette = rankCommands(commands, '').map((c) => c.id);
    expect(palette).toEqual(expect.arrayContaining(['go:agents', 'go:share']));
    await executeCommand(commands, 'go:agents', { ...context, hasProject: false });
    expect(actions.area).toHaveBeenCalledWith('agents');
  });
  it('AC-M23: UX-15 ⌘E is the Environment menu command, in the View menu, the palette and the shortcuts, and only with Requests', async () => {
    const actions = makeActions();
    const commands = createRegistry(actions, projects, context);
    const command = commands.find((c) => c.id === 'requests:environment');
    expect(command?.shortcut).toEqual({ key: 'e' });
    expect(buildMenu(commands, context).find((e) => e.id === 'View')?.children?.map((e) => e.id)).toContain('requests:environment');
    expect(rankCommands(commands, 'environment').map((c) => c.id)).toContain('requests:environment');
    expect(command?.when({ ...context, availablePlaces: ['mocks'] })).toBe(false);
    await executeCommand(commands, 'requests:environment', { ...context, availablePlaces: ['runner'] });
    expect(actions.environment).toHaveBeenCalled();
  });
  it('AC-2 native Settings alias leaves Command 8 owned by the keyboard handler', () => {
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
    const live = { ...context, running: true, desktop: true, anyRunning: true, canShare: true };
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
      ['backend:share', actions.share],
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

describe('commands per platform (T17.C16, amendment 64)', () => {
  const platforms: readonly Platform[] = ['macos', 'windows', 'linux'];
  const ids = (model: MenuModel): string[] =>
    model.flatMap((e) => (e.children ? ids(e.children) : e.role ? [] : [e.id]));
  const roles = (model: MenuModel): string[] =>
    model.flatMap((e) => (e.children ? roles(e.children) : e.role ? [e.role] : []));
  it.each(platforms)('%s: the menu and the palette list the same command ids', (platform) => {
    const local = { ...context, platform, desktop: true };
    const commands = createRegistry(makeActions(), projects, local);
    const palette = rankCommands(
      commands.filter((c) => !c.nativeRole),
      '',
    ).map((c) => c.id);
    expect(ids(buildMenu(commands, local)).sort()).toEqual([...palette].sort());
    expect(new Set(palette).size).toBe(palette.length);
  });
  it.each(platforms)('%s: every shortcut comes from the platform map and is unique', (platform) => {
    const commands = createRegistry(makeActions(), projects, { ...context, platform });
    const bound = commands.filter((c) => c.shortcut);
    expect(Object.fromEntries(bound.map((c) => [c.id, c.shortcut]))).toEqual(SHORTCUTS[platform]);
    const keys = bound.map((c) => JSON.stringify(c.shortcut));
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('uses ⌘ on macOS and Ctrl on Windows and Linux, in the palette and the menu', () => {
    const label = (platform: Platform, id: string) => {
      const local = { ...context, platform };
      const commands = createRegistry(makeActions(), projects, local);
      const shortcut = commands.find((c) => c.id === id)?.shortcut;
      const entry = buildMenu(commands, local)
        .flatMap((e) => e.children ?? [])
        .find((e) => e.id === id);
      expect(entry?.shortcut).toBe(shortcut && shortcutLabel(shortcut, platform));
      return entry?.shortcut;
    };
    expect(label('macos', 'app:search')).toBe('⌘K');
    expect(label('windows', 'app:search')).toBe('Ctrl+K');
    expect(label('linux', 'backend:start-stop')).toBe('Ctrl+Shift+S');
    expect(label('macos', 'view:toggle-sidebar')).toBe('⌃⌘S');
    expect(label('windows', 'view:toggle-sidebar')).toBe('Ctrl+B');
    expect(label('linux', 'view:toggle-sidebar')).toBe('Ctrl+B');
  });
  it('builds the native menu each platform can show', () => {
    const menu = (platform: Platform) => {
      const local = { ...context, platform, desktop: true };
      return buildMenu(createRegistry(makeActions(), projects, local), local);
    };
    const titles = (model: MenuModel) => model.map((e) => e.title);
    const group = (model: MenuModel, id: string) => model.find((e) => e.id === id);
    const mac = menu('macos');
    expect(titles(mac)).toEqual(['Mockyard', 'File', 'Edit', 'View', 'Backend', 'Window', 'Help']);
    expect(roles(mac)).toEqual([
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
    ]);
    for (const platform of ['windows', 'linux'] as const) {
      const model = menu(platform);
      expect(titles(model)).toEqual(['File', 'Edit', 'View', 'Backend', 'Window', 'Help']);
      expect(group(model, 'File')?.children?.at(-1)).toMatchObject({
        role: 'quit',
        title: platform === 'windows' ? 'Exit' : 'Quit',
      });
      expect(group(model, 'Help')?.children?.at(-1)).toMatchObject({ role: 'about' });
      expect(group(model, 'Edit')?.children?.map((e) => e.role)).toEqual([
        'cut',
        'copy',
        'paste',
        'selectAll',
      ]);
    }
    expect(roles(menu('windows'))).toContain('maximize');
    expect(roles(menu('linux'))).not.toContain('minimize');
    expect(
      platforms.map(
        (platform) =>
          group(menu(platform), 'Backend')?.children?.find((e) => e.id === 'backend:show-in-finder')
            ?.title,
      ),
    ).toEqual(platforms.map((platform) => revealTitle(platform)));
  });
  it('reads the platform from the browser', () => {
    expect(platformOf('MacIntel')).toBe('macos');
    expect(platformOf('Win32')).toBe('windows');
    expect(platformOf('Linux x86_64')).toBe('linux');
    expect(platformOf('', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
  });
});

describe('AC-M23: UX-17 one QR', () => {
  it('AC-M23: UX-17 lists one command for the QR, and it opens Connect', async () => {
    const actions = makeActions();
    const live = { ...context, running: true, desktop: true, anyRunning: true };
    const commands = createRegistry(actions, projects, live);
    const qr = commands.filter((c) => /QR/.test(c.title));
    expect(qr.map((c) => c.id)).toEqual(['backend:connect']);
    expect(await executeCommand(commands, 'backend:connect', live)).toBe(true);
    expect(actions.connect).toHaveBeenCalledOnce();
  });
});
