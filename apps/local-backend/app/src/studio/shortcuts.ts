import { HOME } from './projectStore';

export type StudioShortcutActions = Readonly<{
  projects: readonly string[];
  activeProject: string;
  activate: (path: string) => void;
  close: (path: string) => void;
  toggle: (panel: 'sidebar' | 'right' | 'drawer') => void;
  search: () => void;
}>;
/** Temporary shell shortcuts; T17.C4 replaces this with the shared command registry. */
export function installStudioShortcuts(actions: StudioShortcutActions): () => void {
  const handle = (event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      !(event.metaKey || event.ctrlKey) ||
      event.shiftKey ||
      event.isComposing
    )
      return;
    // Let dialogs and existing editors keep their own key handling while they own focus.
    if (document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')) return;
    const key = event.key.toLowerCase();
    let run: (() => void) | undefined;
    if (/^[1-9]$/.test(key) && !event.altKey) {
      const path = actions.projects[Number(key) - 1];
      if (path)
        run = () => {
          actions.activate(path);
        };
    } else if (key === 'k' && !event.altKey) run = actions.search;
    else if (key === 'w' && !event.altKey)
      run = () => {
        if (actions.activeProject !== HOME) actions.close(actions.activeProject);
      };
    else if (key === 'b')
      run = () => {
        actions.toggle(event.altKey ? 'right' : 'sidebar');
      };
    else if (key === 'j' && !event.altKey)
      run = () => {
        actions.toggle('drawer');
      };
    if (run) {
      event.preventDefault();
      event.stopImmediatePropagation();
      run();
    }
  };
  // Capture prevents the reusable Tabs' local close shortcut from also closing a workbench tab.
  document.addEventListener('keydown', handle, true);
  return () => {
    document.removeEventListener('keydown', handle, true);
  };
}
