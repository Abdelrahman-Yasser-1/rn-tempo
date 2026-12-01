import { BRAND } from '../brand';
import type { Place } from '../signal/signalStore';

export type MenuGroup = 'app' | 'File' | 'Edit' | 'View' | 'Backend' | 'Window' | 'Help';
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
export type Shortcut = Readonly<{ key: string; shift?: boolean; alt?: boolean; control?: boolean }>;
export type CommandContext = Readonly<{
  name: string;
  running: boolean;
  starting: boolean;
  busy: boolean;
  canCreate: boolean;
  canManage: boolean;
  hasProject: boolean;
  hasDocs: boolean;
  desktop: boolean;
  modalOpen: boolean;
  anyRunning: boolean;
  helpAvailable?: boolean;
  availablePlaces: readonly Place[];
}>;
export type Command = Readonly<{
  id: string;
  title: string;
  group: string;
  summary?: string;
  kind?: 'project';
  menu?: MenuGroup;
  submenu?: string;
  shortcut?: Shortcut;
  menuShortcut?: Shortcut;
  nativeRole?: NativeRole;
  when: (context: CommandContext) => boolean;
  disabledReason?: string | ((context: CommandContext) => string);
  run: () => void | Promise<void>;
}>;
export type CommandActions = Readonly<{
  create: () => void;
  open: () => void;
  home: () => void;
  start: () => void;
  stop: () => void;
  restart: () => void | Promise<void>;
  connect: () => void;
  copyAddress: () => void | Promise<void>;
  reveal: () => void | Promise<void>;
  stopAll: () => void;
  activate: (path: string) => void;
  place: (place: Place) => void;
  toggleSidebar: () => void;
  theme: (value: 'light' | 'dark' | 'system') => void;
  search: () => void;
  docs: () => void | Promise<void>;
  shortcuts: () => void;
  help: () => void;
}>;
const always = () => true;
const project = (context: CommandContext) => context.hasProject;
const manageable = (context: CommandContext) =>
  context.hasProject && context.canManage && !context.busy;
const noAction = () => {
  /* Disabled entries never execute. */
};
export const isMacPlatform = () => /Mac|iPhone|iPad/.test(navigator.platform);
export function shortcutLabel(shortcut: Shortcut, mac = isMacPlatform()): string {
  const key = shortcut.key === 'Enter' ? '↵' : shortcut.key.toUpperCase();
  return mac
    ? `${shortcut.control ? '⌃' : ''}${shortcut.alt ? '⌥' : ''}${shortcut.shift ? '⇧' : ''}⌘${key}`
    : `Ctrl+${shortcut.control ? 'Ctrl+' : ''}${shortcut.alt ? 'Alt+' : ''}${shortcut.shift ? 'Shift+' : ''}${key}`;
}
export function accelerator(shortcut: Shortcut): string {
  return `CmdOrCtrl+${shortcut.control ? 'Ctrl+' : ''}${shortcut.alt ? 'Alt+' : ''}${shortcut.shift ? 'Shift+' : ''}${shortcut.key}`;
}
export function disabledReason(command: Command, context: CommandContext): string | undefined {
  if (command.nativeRole)
    return context.desktop ? undefined : 'Use the operating system or text field shortcut';
  if (context.modalOpen && !(command.id === 'app:help' && context.helpAvailable)) return 'Close the current dialog first';
  if (command.when(context)) return undefined;
  return typeof command.disabledReason === 'function'
    ? command.disabledReason(context)
    : (command.disabledReason ?? 'Open a backend first');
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

/** The Signal palette, native menu and keyboard share these actions and gates. */
export function createRegistry(
  actions: CommandActions,
  backends: readonly Readonly<{ path: string; name: string }>[],
  context: CommandContext,
): readonly Command[] {
  const command = (
    id: string,
    title: string,
    menu: MenuGroup,
    run: Command['run'],
    when: Command['when'] = always,
    shortcut?: Shortcut,
    reason: Command['disabledReason'] = 'Open a backend first',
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
  const native = (role: NativeRole, title: string, menu: MenuGroup): Command => ({
    ...command(`native.${role}`, title, menu, noAction, (c) => c.desktop),
    nativeRole: role,
  });
  const running = (c: CommandContext) => manageable(c) && c.running;
  const name = context.name || 'backend';
  return [
    native('about', `About ${BRAND.product.name}`, 'app'),
    native('hide', `Hide ${BRAND.product.name}`, 'app'),
    native('quit', `Quit ${BRAND.product.name}`, 'app'),
    command(
      'backend:new',
      'New backend…',
      'File',
      actions.create,
      (c) => c.desktop || c.canCreate,
      { key: 'n' },
      'Only the owner can create backends',
    ),
    command('backend:open-folder', 'Open folder…', 'File', actions.open, always, { key: 'o' }),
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
    command('go:home', 'Home', 'View', actions.home, always, { key: '0' }),
    ...(['endpoints', 'data', 'traffic'] as const).map((place, i) =>
      command(
        `go:${place}`,
        { endpoints: 'Endpoints', data: 'Data', traffic: 'Traffic' }[place],
        'View',
        () => {
          actions.place(place);
        },
        (c) => c.hasProject && c.availablePlaces.includes(place),
        { key: ['1', '3', '4'][i] ?? '1' },
        'Open a backend with access to this place',
      ),
    ),
    command('view:toggle-sidebar', 'Show or hide sidebar', 'View', actions.toggleSidebar, always, {
      key: 's',
      control: true,
    }),
    command('app:search', 'Search and actions', 'View', actions.search, always, { key: 'k' }),
    ...(['system', 'light', 'dark'] as const).map((tone) => ({
      ...command(
        `app:appearance:${tone}`,
        { system: 'System', light: 'Light', dark: 'Dark' }[tone],
        'View',
        () => {
          actions.theme(tone);
        },
      ),
      submenu: 'Appearance',
    })),
    command(
      'backend:start-stop',
      `${context.running ? 'Stop' : 'Start'} ${name}`,
      'Backend',
      context.running ? actions.stop : actions.start,
      (c) => manageable(c) && !c.starting,
      { key: 's', shift: true },
      'Select a backend you can manage and wait for pending actions',
    ),
    command(
      'backend:restart',
      `Restart ${name}`,
      'Backend',
      actions.restart,
      running,
      undefined,
      'Start a backend you can manage and wait for pending actions',
    ),
    command('backend:connect', 'Connect a device…', 'Backend', actions.connect, project),
    command(
      'backend:copy-address',
      'Copy address',
      'Backend',
      actions.copyAddress,
      (c) => c.hasProject && c.running,
      undefined,
      'Start a backend to copy its address',
    ),
    command(
      'backend:show-in-finder',
      'Show in Finder',
      'Backend',
      actions.reveal,
      (c) => c.desktop && c.hasProject,
      undefined,
      'Open a backend in the desktop app',
    ),
    {
      ...command(
        'go:settings',
        'Settings',
        'Backend',
        () => {
          actions.place('settings');
        },
        (c) => c.hasProject && c.availablePlaces.includes('settings'),
        { key: '5' },
        'Open a backend you can manage',
      ),
      menuShortcut: { key: ',' },
    },
    native('minimize', 'Minimize', 'Window'),
    native('maximize', 'Zoom', 'Window'),
    command(
      'backend:stop-all',
      'Stop all backends',
      'Window',
      actions.stopAll,
      (c) => c.anyRunning && !c.busy,
      undefined,
      'No running backends you can manage',
    ),
    ...backends.map((b) => ({
      ...command(`open:${b.path}`, `Open ${b.name}`, 'Window', () => {
        actions.activate(b.path);
      }),
      kind: 'project' as const,
    })),
    command('app:help', 'Help for this screen', 'Help', actions.help, always, { key: '/', shift: true }),
    command('app:shortcuts', 'Keyboard shortcuts', 'Help', actions.shortcuts, always, { key: '/' }),
    command(
      'docs',
      'Documentation',
      'Help',
      actions.docs,
      (c) => c.hasDocs && c.hasProject && c.running,
      undefined,
      'Start a backend to open its API documentation',
    ),
  ];
}
