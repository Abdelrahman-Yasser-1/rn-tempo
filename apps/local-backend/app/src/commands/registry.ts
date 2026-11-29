import { BRAND } from '../brand';
import { HOME } from '../studio/projectStore';
import { SECTIONS } from '../studio/sections';
import type { SectionId } from '../studio/sections';

export type MenuGroup =
  'app' | 'File' | 'Edit' | 'View' | 'Backend' | 'Request' | 'Window' | 'Help';
export type NativeRole =
  | 'about'
  | 'hide'
  | 'quit'
  | 'undo'
  | 'redo'
  | 'cut'
  | 'copy'
  | 'paste'
  | 'selectAll'
  | 'minimize'
  | 'maximize';
export type Shortcut = Readonly<{ key: string; shift?: boolean; alt?: boolean }>;
export type CommandContext = Readonly<{
  activeProject: string;
  projects: readonly string[];
  running: boolean;
  starting: boolean;
  busy: boolean;
  canCreate: boolean;
  canManage: boolean;
  hasProject: boolean;
  hasDocs: boolean;
  desktop: boolean;
  modalOpen: boolean;
  selectionCount: number;
  tabKind: 'home' | 'section';
}>;
export type Command = Readonly<{
  id: string;
  title: string;
  group: string;
  kind?: 'project' | 'section';
  menu?: MenuGroup;
  submenu?: string;
  shortcut?: Shortcut;
  nativeRole?: NativeRole;
  when: (context: CommandContext) => boolean;
  disabledReason?: string | ((context: CommandContext) => string);
  run: () => void | Promise<void>;
}>;
export type CommandActions = Readonly<{
  create: () => void;
  open: () => void;
  close: () => void;
  start: () => void;
  stop: () => void;
  reload: () => void | Promise<void>;
  activate: (path: string) => void;
  section: (section: SectionId) => void;
  toggle: (panel: 'sidebar' | 'right' | 'drawer') => void;
  theme: (value: 'light' | 'dark' | 'system') => void;
  search: () => void;
  palette: () => void;
  shortcuts: () => void;
  docs: () => void | Promise<void>;
}>;
export const LATER = 'Available in a later release';
const always = () => true;
const project = (context: CommandContext) => context.hasProject;
const manageable = (context: CommandContext) =>
  context.hasProject && context.canManage && !context.busy;
const unavailable = () => false;
const noAction = () => {
  /* Disabled entries never execute. */
};
export const isMacPlatform = () => /Mac|iPhone|iPad/.test(navigator.platform);
export function shortcutLabel(shortcut: Shortcut, mac = isMacPlatform()): string {
  const key = shortcut.key === 'Enter' ? '↵' : shortcut.key.toUpperCase();
  return mac
    ? `${shortcut.alt ? '⌥' : ''}${shortcut.shift ? '⇧' : ''}⌘${key}`
    : `Ctrl+${shortcut.alt ? 'Alt+' : ''}${shortcut.shift ? 'Shift+' : ''}${key}`;
}
export function accelerator(shortcut: Shortcut): string {
  return `CmdOrCtrl+${shortcut.alt ? 'Alt+' : ''}${shortcut.shift ? 'Shift+' : ''}${shortcut.key}`;
}
export function disabledReason(command: Command, context: CommandContext): string | undefined {
  if (command.nativeRole)
    return context.desktop ? undefined : 'Use the operating system or text field shortcut';
  if (context.modalOpen) return 'Close the current dialog first';
  if (command.when(context)) return undefined;
  return typeof command.disabledReason === 'function'
    ? command.disabledReason(context)
    : (command.disabledReason ?? 'Open a project first');
}
export async function executeCommand(
  commands: readonly Command[],
  id: string,
  context: CommandContext,
): Promise<boolean> {
  const command = commands.find((entry) => entry.id === id);
  if (!command || command.nativeRole || disabledReason(command, context)) return false;
  await command.run();
  return true;
}

/** All application actions, search destinations and menu metadata live here. */
export function createRegistry(
  actions: CommandActions,
  projects: readonly Readonly<{ path: string; name: string }>[],
): readonly Command[] {
  const command = (
    id: string,
    title: string,
    menu: MenuGroup,
    run: Command['run'],
    when: Command['when'] = always,
    shortcut?: Shortcut,
    reason?: Command['disabledReason'],
  ): Command => ({
    id,
    title,
    group: menu === 'app' ? BRAND.product.name : menu,
    menu,
    run,
    when,
    shortcut,
    disabledReason: reason,
  });
  const later = (id: string, title: string, menu: MenuGroup, shortcut?: Shortcut): Command =>
    command(id, title, menu, noAction, unavailable, shortcut, LATER);
  const native = (role: NativeRole, title: string, menu: MenuGroup): Command => ({
    ...command(`native.${role}`, title, menu, noAction, (c) => c.desktop),
    nativeRole: role,
  });
  return [
    native('about', `About ${BRAND.product.name}`, 'app'),
    later('app.updates', 'Check for updates', 'app'),
    command(
      'project.settings',
      'Settings',
      'app',
      () => {
        actions.section('settings');
      },
      project,
      { key: ',' },
    ),
    native('hide', `Hide ${BRAND.product.name}`, 'app'),
    native('quit', `Quit ${BRAND.product.name}`, 'app'),
    command(
      'project.new',
      'New project',
      'File',
      actions.create,
      (c) => c.canCreate,
      { key: 'n' },
      'Only the owner can create projects',
    ),
    later('request.new', 'New request', 'File', { key: 't' }),
    command('project.open', 'Open folder', 'File', actions.open, always, { key: 'o' }),
    later('file.import', 'Import', 'File'),
    later('file.export', 'Export', 'File'),
    command(
      'tab.close',
      'Close tab',
      'File',
      actions.close,
      (c) => c.activeProject !== HOME,
      { key: 'w' },
      'Home stays open',
    ),
    ...(['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'] as const).map((role) =>
      native(
        role,
        {
          undo: 'Undo',
          redo: 'Redo',
          cut: 'Cut',
          copy: 'Copy',
          paste: 'Paste',
          selectAll: 'Select all',
        }[role],
        'Edit',
      ),
    ),
    later('edit.duplicate', 'Duplicate', 'Edit', { key: 'd' }),
    command('edit.find', 'Find', 'Edit', actions.search, always, { key: 'f' }),
    later('edit.replace', 'Find and replace', 'Edit', { key: 'f', shift: true }),
    command('search', 'Search', 'View', actions.search, always, { key: 'k' }),
    command('palette', 'Command palette', 'View', actions.palette, always, {
      key: 'p',
      shift: true,
    }),
    command(
      'layout.sidebar',
      'Toggle sidebar',
      'View',
      () => {
        actions.toggle('sidebar');
      },
      project,
      { key: 'b' },
    ),
    command(
      'layout.right',
      'Toggle right bar',
      'View',
      () => {
        actions.toggle('right');
      },
      project,
      { key: 'b', alt: true },
    ),
    command(
      'layout.drawer',
      'Toggle drawer',
      'View',
      () => {
        actions.toggle('drawer');
      },
      project,
      { key: 'j' },
    ),
    later('layout.response', 'Response pane', 'View'),
    ...(['light', 'dark', 'system'] as const).map((tone): Command => ({
      ...command(`theme.${tone}`, `${tone[0]?.toUpperCase() ?? ''}${tone.slice(1)}`, 'View', () => {
        actions.theme(tone);
      }),
      submenu: 'Appearance',
    })),
    command(
      'project.start',
      'Start project',
      'Backend',
      actions.start,
      (c) => manageable(c) && !c.running && !c.starting,
      { key: 'r' },
      'Select a stopped project you can manage',
    ),
    command(
      'project.stop',
      'Stop project',
      'Backend',
      actions.stop,
      (c) => manageable(c) && c.running,
      { key: '.' },
      'Select a running project you can manage',
    ),
    command('reload', 'Reload', 'Backend', actions.reload),
    later('project.restart', 'Restart', 'Backend'),
    later('project.copy-url', 'Copy base URL', 'Backend'),
    later('project.qr', 'Show device QR', 'Backend'),
    later('project.snapshots', 'Snapshots', 'Backend'),
    later('project.reset', 'Reset to seed', 'Backend'),
    later('project.proxy', 'Proxy mode', 'Backend'),
    later('project.simulate', 'Simulate', 'Backend'),
    ...(
      [
        ['send', 'Send', { key: 'Enter' }],
        ['save', 'Save', { key: 's' }],
        ['curl', 'Copy as cURL'],
        ['paste-curl', 'Paste cURL'],
        ['code', 'Generate code'],
        ['run', 'Run collection'],
        ['environments', 'Environments'],
      ] as const
    ).map(([id, title, shortcut]) => later(`request.${id}`, title, 'Request', shortcut)),
    native('minimize', 'Minimize', 'Window'),
    native('maximize', 'Zoom', 'Window'),
    command('home', 'Home', 'Window', () => {
      actions.activate(HOME);
    }),
    ...Array.from({ length: 9 }, (_, index) =>
      command(
        `project.switch.${index + 1}`,
        `Switch project ${index + 1}`,
        'Window',
        () => {
          const path = projects[index]?.path;
          if (path) actions.activate(path);
        },
        (c) => c.projects[index] !== undefined,
        { key: String(index + 1) },
        'No project at this position',
      ),
    ),
    command(
      'docs',
      'Documentation',
      'Help',
      actions.docs,
      (c) => c.hasDocs && c.hasProject && c.running,
      undefined,
      (c) =>
        c.hasDocs
          ? 'Start a project to open its API documentation'
          : 'Documentation is unavailable in this backend API',
    ),
    command('shortcuts', 'Show shortcuts', 'Help', actions.shortcuts, always, { key: '/' }),
    later('help.mcp', 'Connect an AI agent (MCP)', 'Help'),
    later('help.releases', 'Release notes', 'Help'),
    later('help.issue', 'Report an issue', 'Help'),
    ...projects
      .filter((p) => p.path !== HOME)
      .map((p): Command => ({
        id: `open:${p.path}`,
        title: p.name,
        group: 'Projects',
        kind: 'project',
        when: always,
        run: () => {
          actions.activate(p.path);
        },
      })),
    ...SECTIONS.map((section): Command => ({
      id: `section:${section.id}`,
      title: section.label,
      group: 'Sections',
      kind: 'section',
      when: project,
      run: () => {
        actions.section(section.id);
      },
    })),
  ];
}
