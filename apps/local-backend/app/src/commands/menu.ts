import { BRAND } from '../brand';
import { accelerator, disabledReason, shortcutLabel } from './registry';
import type { Command, CommandContext, MenuGroup, NativeRole } from './registry';

export type MenuEntry = Readonly<{
  id: string;
  title: string;
  enabled: boolean;
  disabledReason?: string;
  shortcut?: string;
  accelerator?: string;
  role?: NativeRole;
  children?: readonly MenuEntry[];
}>;
export type MenuModel = readonly MenuEntry[];
const GROUPS: readonly MenuGroup[] = ['app', 'File', 'Edit', 'View', 'Backend', 'Window', 'Help'];
/** Serializable model shared by ContextMenu and Rust. No callbacks cross IPC. */
export function buildMenu(commands: readonly Command[], context: CommandContext): MenuModel {
  return GROUPS.map((group) => {
    const children: MenuEntry[] = [];
    for (const command of commands.filter((entry) => entry.menu === group)) {
      const reason = disabledReason(command, context);
      const shortcut = command.menuShortcut ?? command.shortcut;
      const entry: MenuEntry = {
        id: command.id,
        title: command.title,
        enabled: reason === undefined,
        disabledReason: reason,
        role: command.nativeRole,
        shortcut: shortcut ? shortcutLabel(shortcut, context.platform) : undefined,
        accelerator: shortcut ? accelerator(shortcut) : undefined,
      };
      if (command.submenu) {
        const existing = children.findIndex((item) => item.id === `submenu:${command.submenu}`);
        if (existing >= 0) {
          const previous = children[existing];
          if (previous)
            children[existing] = { ...previous, children: [...(previous.children ?? []), entry] };
        } else
          children.push({
            id: `submenu:${command.submenu}`,
            title: command.submenu,
            enabled: true,
            children: [entry],
          });
      } else children.push(entry);
    }
    return {
      id: group,
      title: group === 'app' ? BRAND.product.name : group,
      enabled: true,
      children,
    };
  }).filter((entry) => entry.children.length > 0);
}
export function menuCommandIds(
  model: MenuModel,
  commands?: readonly Command[],
): ReadonlySet<string> {
  const ids = new Set<string>();
  const visit = (entries: MenuModel) => {
    for (const entry of entries) {
      const shortcut = commands?.find((command) => command.id === entry.id)?.shortcut;
      if (
        entry.accelerator &&
        (!commands || (shortcut && accelerator(shortcut) === entry.accelerator))
      )
        ids.add(entry.id);
      if (entry.children) visit(entry.children);
    }
  };
  visit(model);
  return ids;
}
