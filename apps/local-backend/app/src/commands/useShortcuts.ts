import { useEffect } from 'react';
import type { Command, Shortcut } from './registry';

export function matchesShortcut(event: KeyboardEvent, shortcut: Shortcut): boolean {
  // Accept either platform modifier, as do the existing tabs/editors.
  // Option can change event.key on macOS (Option+B becomes ∫); code retains the physical key.
  const keyMatches =
    event.key.toLowerCase() === shortcut.key.toLowerCase() ||
    (shortcut.alt && event.code === `Key${shortcut.key.toUpperCase()}`);
  return (
    (event.metaKey || event.ctrlKey) &&
    event.shiftKey === Boolean(shortcut.shift) &&
    event.altKey === Boolean(shortcut.alt) &&
    Boolean(keyMatches)
  );
}
export function installShortcuts(
  commands: readonly Command[],
  run: (id: string) => void,
  nativeOwned: ReadonlySet<string> = new Set(),
): () => void {
  const handle = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.repeat) return;
    const command = commands.find(
      (entry) => entry.shortcut && matchesShortcut(event, entry.shortcut),
    );
    if (!command) return;
    // Consume native-owned keys without invoking: stops Tabs from also closing on Cmd+W.
    // Native accelerators still reach the OS menu; preventDefault only cancels web defaults.
    if (nativeOwned.has(command.id)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')) return;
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
