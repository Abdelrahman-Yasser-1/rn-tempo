import { useEffect } from 'react';
import { currentPlatform, type Command, type Platform, type Shortcut } from './registry';

export function matchesShortcut(
  event: KeyboardEvent,
  shortcut: Shortcut,
  platform: Platform = currentPlatform(),
): boolean {
  // ⌘ on macOS (⌃⌘ when the shortcut asks for Control too), Ctrl alone on Windows and Linux.
  // Option can change event.key on macOS (Option+B becomes ∫); code retains the physical key.
  const keyMatches =
    event.key.toLowerCase() === shortcut.key.toLowerCase() ||
    (shortcut.key === '/' && event.code === 'Slash') ||
    (shortcut.alt && event.code === `Key${shortcut.key.toUpperCase()}`);
  const modifier =
    platform === 'macos'
      ? event.metaKey && event.ctrlKey === Boolean(shortcut.control)
      : event.ctrlKey && !event.metaKey && !shortcut.control;
  return (
    modifier &&
    event.shiftKey === Boolean(shortcut.shift) &&
    event.altKey === Boolean(shortcut.alt) &&
    Boolean(keyMatches)
  );
}
export function installShortcuts(
  commands: readonly Command[],
  run: (id: string) => void,
  nativeOwned: ReadonlySet<string> = new Set(),
  platform: Platform = currentPlatform(),
): () => void {
  const handle = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.repeat) return;
    const command = commands.find(
      (entry) => entry.shortcut && matchesShortcut(event, entry.shortcut, platform),
    );
    if (!command) return;
    // Consume native-owned keys without invoking the command twice.
    // Native accelerators still reach the OS menu; preventDefault only cancels web defaults.
    if (nativeOwned.has(command.id)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (
      command.id !== 'app:help' &&
      document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')
    )
      return;
    event.preventDefault();
    event.stopImmediatePropagation();
    run(command.id);
  };
  document.addEventListener('keydown', handle, true);
  return () => {
    document.removeEventListener('keydown', handle, true);
  };
}
export function useShortcuts(
  commands: readonly Command[],
  run: (id: string) => void,
  nativeOwned?: ReadonlySet<string>,
) {
  useEffect(() => installShortcuts(commands, run, nativeOwned), [commands, run, nativeOwned]);
}
