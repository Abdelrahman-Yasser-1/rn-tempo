import { Fragment } from 'react';
import { shortcutLabel, type Command } from '../commands/registry';
import { Modal } from '../ui/Modal';

const listShortcuts = [
  ['↑ ↓', 'Move'],
  ['↵', 'Open'],
  ['⇧F10', 'Actions menu'],
  ['⌫', 'Delete (asks first)'],
] as const;

export function ShortcutsSheet({ commands, onClose }: Readonly<{
  commands: readonly Command[];
  onClose: () => void;
}>) {
  const title = commands.find((command) => command.id === 'app:shortcuts')?.title;
  const groups = new Map<string, Command[]>();
  for (const command of commands) {
    if (!command.shortcut && !command.menuShortcut) continue;
    const group = command.group;
    groups.set(group, [...(groups.get(group) ?? []), command]);
  }
  return (
    <Modal title={title ?? ''} onClose={onClose} wide>
      <div className="signal-section-heading">
        <button type="button" onClick={onClose} aria-label={`Close ${title?.toLowerCase()}`}>
          Close
        </button>
      </div>
      <div className="signal-shortcut-groups">
        {[...groups].map(([group, entries]) => (
          <section key={group} aria-label={group}>
            <h3>{group}</h3>
            <dl>
              {entries.map((command) => (
                <Fragment key={command.id}>
                  <dt>
                    {[command.shortcut, command.menuShortcut].filter((shortcut) => shortcut !== undefined)
                      .map((shortcut) => <kbd className="kbd" key={shortcutLabel(shortcut)}>{shortcutLabel(shortcut)}</kbd>)}
                  </dt>
                  <dd>{command.title}</dd>
                </Fragment>
              ))}
            </dl>
          </section>
        ))}
        <section aria-label="Lists">
          <h3>Lists</h3>
          <dl>
            {listShortcuts.map(([keys, description]) => (
              <Fragment key={keys}>
                <dt><kbd className="kbd">{keys}</kbd></dt>
                <dd>{description}</dd>
              </Fragment>
            ))}
          </dl>
        </section>
      </div>
    </Modal>
  );
}
