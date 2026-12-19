import { BRAND } from '../brand';
import type { Area, Place } from '../yard/signalStore';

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
/** The operating system a shortcut and menu are built for. The web build uses the browser's OS. */
export type Platform = 'macos' | 'windows' | 'linux';
export type CommandContext = Readonly<{
  platform?: Platform;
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
  /** Whether first-visit tips show (T17.J1); names the tips command. */
  tipsEnabled?: boolean;
  /** Backends on this computer can get a share link; a team server's cannot (T17.I3). */
  canShare?: boolean;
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
  /** Opens Share a link for the selected backend (T17.I3). */
  share: () => void;
  copyAddress: () => void | Promise<void>;
  reveal: () => void | Promise<void>;
  stopAll: () => void;
  activate: (path: string) => void;
  place: (place: Place) => void;
  /** Opens a workspace place on the rail: Agents or Share. */
  area: (area: Area) => void;
  toggleSidebar: () => void;
  /** Opens Requests, then its Environment menu (UX-15). */
  environment: () => void;
  theme: (value: 'light' | 'dark' | 'system') => void;
  search: () => void;
  docs: () => void | Promise<void>;
  shortcuts: () => void;
  help: () => void;
  /** Turns first-visit tips on or off (T17.J1). */
  tips?: () => void;
  /** Shows every tip and tour again (T17.J1). */
  resetGuide?: () => void;
}>;
const always = () => true;
const project = (context: CommandContext) => context.hasProject;
const manageable = (context: CommandContext) =>
  context.hasProject && context.canManage && !context.busy;
const noAction = () => {
  /* Disabled entries never execute. */
};
/** Reads the OS from the platform string (`MacIntel`, `Win32`, `Linux x86_64`), or the user agent when it is empty. */
export function platformOf(platform: string, userAgent = ''): Platform {
  const os = platform || userAgent;
  if (/Mac|iPhone|iPad/.test(os)) return 'macos';
  if (/Win/.test(os)) return 'windows';
  return 'linux';
}
/** The desktop chrome's OS when the shell set one, otherwise the browser's. */
export function currentPlatform(): Platform {
  const os = typeof document === 'undefined' ? undefined : document.documentElement.dataset.os;
  if (os === 'macos' || os === 'windows' || os === 'linux') return os;
  return typeof navigator === 'undefined'
    ? 'linux'
    : platformOf(navigator.platform, navigator.userAgent);
}

/**
 * The per-platform shortcut map (amendment 64, T17.C16). ⌘ on macOS, Ctrl on Windows and Linux. A shortcut that
 * needs both modifiers on macOS (⌃⌘S) has no Ctrl+Ctrl form, so Windows and Linux use the common Ctrl+B instead.
 */
const SHARED_SHORTCUTS: Readonly<Record<string, Shortcut>> = {
  'backend:new': { key: 'n' },
  'backend:open-folder': { key: 'o' },
  // ⌘1 to ⌘6 follow the rail, top to bottom (T17.M15); Traffic and Settings, which open from a backend, come after.
  'go:home': { key: '1' },
  'go:runner': { key: '2' },
  'go:mocks': { key: '3' },
  'go:content': { key: '4' },
  'go:agents': { key: '5' },
  'go:share': { key: '6' },
  // Opens Requests and its environment menu (UX-15).
  'requests:environment': { key: 'e' },
  'go:traffic': { key: '7' },
  'go:settings': { key: '8' },
  'app:search': { key: 'k' },
  'backend:start-stop': { key: 's', shift: true },
  'app:help': { key: '/', shift: true },
  'app:shortcuts': { key: '/' },
};
export const SHORTCUTS: Readonly<Record<Platform, Readonly<Record<string, Shortcut>>>> = {
  macos: { ...SHARED_SHORTCUTS, 'view:toggle-sidebar': { key: 's', control: true } },
  windows: { ...SHARED_SHORTCUTS, 'view:toggle-sidebar': { key: 'b' } },
  linux: { ...SHARED_SHORTCUTS, 'view:toggle-sidebar': { key: 'b' } },
};
/** Menu-only aliases: the platform's usual Settings key. */
const MENU_SHORTCUTS: Readonly<Record<string, Shortcut>> = { 'go:settings': { key: ',' } };

/** What the OS calls showing a folder in its file manager. */
export function revealTitle(platform: Platform = currentPlatform()): string {
  return {
    macos: 'Show in Finder',
    windows: 'Show in File Explorer',
    linux: 'Show in file manager',
  }[platform];
}

export function shortcutLabel(shortcut: Shortcut, platform: Platform = currentPlatform()): string {
  const key = shortcut.key === 'Enter' ? '↵' : shortcut.key.toUpperCase();
  return platform === 'macos'
    ? `${shortcut.control ? '⌃' : ''}${shortcut.alt ? '⌥' : ''}${shortcut.shift ? '⇧' : ''}⌘${key}`
    : `Ctrl+${shortcut.alt ? 'Alt+' : ''}${shortcut.shift ? 'Shift+' : ''}${key}`;
}
export function accelerator(shortcut: Shortcut): string {
  return `CmdOrCtrl+${shortcut.control ? 'Ctrl+' : ''}${shortcut.alt ? 'Alt+' : ''}${shortcut.shift ? 'Shift+' : ''}${shortcut.key}`;
}
export function disabledReason(command: Command, context: CommandContext): string | undefined {
  if (command.nativeRole)
    return context.desktop ? undefined : 'Use the operating system or text field shortcut';
  if (context.modalOpen && !(command.id === 'app:help' && context.helpAvailable))
    return 'Close the current dialog first';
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

/**
 * The palette, native menu and keyboard share these actions and gates. The platform picks the shortcuts and the
 * menu's shape: macOS has the app menu (About, Hide, Quit); Windows and Linux put Exit or Quit at the end of File
 * and About at the end of Help, and leave out the Edit roles their menus cannot provide (Undo and Redo).
 */
export function createRegistry(
  actions: CommandActions,
  backends: readonly Readonly<{ path: string; name: string }>[],
  context: CommandContext,
): readonly Command[] {
  const platform = context.platform ?? currentPlatform();
  const mac = platform === 'macos';
  const keys = SHORTCUTS[platform];
  const command = (
    id: string,
    title: string,
    menu: MenuGroup,
    run: Command['run'],
    when: Command['when'] = always,
    reason: Command['disabledReason'] = 'Open a backend first',
  ): Command => ({
    id,
    title,
    group: menu === 'app' ? BRAND.product.name : menu,
    menu,
    run,
    when,
    shortcut: keys[id],
    ...(MENU_SHORTCUTS[id] ? { menuShortcut: MENU_SHORTCUTS[id] } : {}),
    disabledReason: reason,
  });
  const native = (role: NativeRole, title: string, menu: MenuGroup): Command => ({
    ...command(`native.${role}`, title, menu, noAction, (c) => c.desktop),
    nativeRole: role,
  });
  const placeCommand = (place: 'mocks' | 'runner' | 'content' | 'traffic'): Command =>
    command(
      `go:${place}`,
      { mocks: 'Mocks', runner: 'Requests', content: 'Content', traffic: 'Traffic' }[place],
      'View',
      () => {
        actions.place(place);
      },
      (c) => c.hasProject && c.availablePlaces.includes(place),
      'Open a backend with access to this place',
    );
  const running = (c: CommandContext) => manageable(c) && c.running;
  const name = context.name || 'backend';
  const about = native('about', `About ${BRAND.product.name}`, mac ? 'app' : 'Help');
  const quit = native(
    'quit',
    { macos: `Quit ${BRAND.product.name}`, windows: 'Exit', linux: 'Quit' }[platform],
    mac ? 'app' : 'File',
  );
  const editRoles = mac
    ? (['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'] as const)
    : (['cut', 'copy', 'paste', 'selectAll'] as const);
  return [
    ...(mac ? [about, native('hide', `Hide ${BRAND.product.name}`, 'app'), quit] : []),
    command(
      'backend:new',
      'New backend…',
      'File',
      actions.create,
      (c) => c.desktop || c.canCreate,
      'Only the owner can create backends',
    ),
    command('backend:open-folder', 'Open folder…', 'File', actions.open),
    ...(mac ? [] : [quit]),
    ...editRoles.map((role) =>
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
    command('go:home', 'Home', 'View', actions.home),
    ...(['runner', 'mocks', 'content'] as const).map((place) => placeCommand(place)),
    ...(['agents', 'share'] as const).map((area) =>
      command(`go:${area}`, { agents: 'Agents', share: 'Share' }[area], 'View', () => {
        actions.area(area);
      }),
    ),
    placeCommand('traffic'),
    command('view:toggle-sidebar', 'Show or hide sidebar', 'View', actions.toggleSidebar),
    command('app:search', 'Search and actions', 'View', actions.search),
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
      'Select a backend you can manage and wait for pending actions',
    ),
    command(
      'backend:restart',
      `Restart ${name}`,
      'Backend',
      actions.restart,
      running,
      'Start a backend you can manage and wait for pending actions',
    ),
    // The one QR entry: Connect holds the phone address QR and, over HTTPS, the CA one (UX-17).
    command('backend:connect', 'Connect a device (QR)…', 'Backend', actions.connect, project),
    command(
      'backend:share',
      'Share a link…',
      'Backend',
      actions.share,
      (c) => c.canShare === true && c.hasProject && c.running,
      'Start a backend on this computer to share a link to it',
    ),
    command(
      'backend:copy-address',
      'Copy address',
      'Backend',
      actions.copyAddress,
      (c) => c.hasProject && c.running,
      'Start a backend to copy its address',
    ),
    command(
      'backend:show-in-finder',
      revealTitle(platform),
      'Backend',
      actions.reveal,
      (c) => c.desktop && c.hasProject,
      'Open a backend in the desktop app',
    ),
    command(
      'go:settings',
      'Settings',
      'Backend',
      () => {
        actions.place('settings');
      },
      (c) => c.hasProject && c.availablePlaces.includes('settings'),
      'Open a backend you can manage',
    ),
    // Linux menus cannot hold the minimize and maximize roles; its title bar has both buttons.
    ...(platform === 'linux'
      ? []
      : [
          native('minimize', 'Minimize', 'Window'),
          native('maximize', mac ? 'Zoom' : 'Maximize', 'Window'),
        ]),
    command(
      'backend:stop-all',
      'Stop all backends',
      'Window',
      actions.stopAll,
      (c) => c.anyRunning && !c.busy,
      'No running backends you can manage',
    ),
    ...backends.map((b) => ({
      ...command(`open:${b.path}`, `Open ${b.name}`, 'Window', () => {
        actions.activate(b.path);
      }),
      kind: 'project' as const,
    })),
    command(
      'requests:environment',
      'Environment menu',
      'View',
      actions.environment,
      (c) => c.hasProject && c.availablePlaces.includes('runner'),
      'Open a backend with Requests first',
    ),
    command('app:help', 'Help for this screen', 'Help', actions.help),
    command('app:shortcuts', 'Keyboard shortcuts', 'Help', actions.shortcuts),
    ...(actions.tips
      ? [command('app:tips', context.tipsEnabled === false ? 'Show tips' : 'Hide tips', 'Help', actions.tips)]
      : []),
    ...(actions.resetGuide
      ? [command('app:reset-guide', 'Reset tips and tours', 'Help', actions.resetGuide)]
      : []),
    command(
      'docs',
      'Documentation',
      'Help',
      actions.docs,
      (c) => c.hasDocs && c.hasProject && c.running,
      'Start a backend to open its API documentation',
    ),
    ...(mac ? [] : [about]),
  ];
}
