import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BRAND } from '../brand';
import { disabledReason, shortcutLabel } from './registry';
import type { Command, CommandContext } from './registry';
import './commands.css';
import { matchScore } from '../guide/matching';
import { searchGuideHits } from '../guide';

/** Exact prefixes, then substrings, then ordered character matches. Stable ties preserve registry order. */
export function rankCommands(commands: readonly Command[], query: string): readonly Command[] {

  return commands
    .map((command) => ({ command, score: matchScore(command.title, command.group, query) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.command);
}
export function CommandPalette({
  mode,
  commands,
  context,
  onClose,
  onRun,
  onGuide,
}: Readonly<{
  mode: 'search' | 'commands';
  commands: readonly Command[];
  context: CommandContext;
  onClose: () => void;
  onRun: (id: string) => void;
  onGuide?: (id: string) => void;
}>) {
  const prefix = useId();
  const input = useRef<HTMLInputElement>(null);
  const closing = useRef(false);
  const [previous] = useState(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  // A5: ">" limits the list to actions and "?" to guide pages.
  const scope = query.startsWith('?') ? 'guide' : query.startsWith('>') ? 'actions' : 'all';
  const text = scope === 'all' ? query : query.slice(1);
  const actions = scope === 'guide' ? [] : rankCommands(commands.filter(command => !command.nativeRole), text);
  const guides: readonly Command[] = onGuide && scope !== 'actions' ? searchGuideHits(text).map(({ page, question }) => ({
    id: `guide:${page.id}`, title: question ?? page.title, summary: question ? page.title : page.summary, group: 'Guide',
    when: () => true, run: () => { onGuide(page.id); },
  })) : [];
  const results = [...actions, ...guides];
  const index = Math.min(active, Math.max(0, results.length - 1));
  const selected = results[index];
  // The palette itself is a dialog; commands are evaluated for the underlying window.
  const availableContext = { ...context, modalOpen: false };
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const field = input.current;
    field?.focus();
    const contain = (event: FocusEvent) => {
      if (
        !closing.current &&
        event.target instanceof Node &&
        !input.current?.closest('[role="dialog"]')?.contains(event.target)
      )
        input.current?.focus();
    };
    document.addEventListener('focusin', contain);
    return () => {
      document.removeEventListener('focusin', contain);
      if (
        previous?.isConnected &&
        (document.activeElement === document.body || document.activeElement === field)
      )
        previous.focus();
    };
  }, [previous]);
  useEffect(() => {
    const option = document.getElementById(`${prefix}-option-${index}`);
    if (option && typeof option.scrollIntoView === 'function')
      option.scrollIntoView({ block: 'nearest' });
  }, [prefix, index, selected?.id]);
  const run = (command: Command) => {
    if (disabledReason(command, availableContext)) return;
    closing.current = true;
    onClose();
    // Restore focus before an action opens another dialog or a new destination.
    previous?.focus();
    if (command.id.startsWith('guide:')) onGuide?.(command.id.slice(6));
    else onRun(command.id);
  };
  const title = mode === 'commands' ? 'Command palette' : `Search ${BRAND.product.name}`;
  return createPortal(
    <div
      className="commands-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close.current();
      }}
    >
      <div
        className="commands-palette"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${prefix}-title`}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
          if (event.key === 'Tab') {
            event.preventDefault();
            input.current?.focus();
          }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setActive(
              results.length
                ? (index + (event.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length
                : 0,
            );
          }
          if (event.key === 'Enter' && selected) {
            event.preventDefault();
            run(selected);
          }
        }}
      >
        <h2 id={`${prefix}-title`}>{title}</h2>
        <input
          ref={input}
          role="combobox"
          aria-label={title}
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls={`${prefix}-results`}
          aria-activedescendant={selected ? `${prefix}-option-${index}` : undefined}
          value={query}
          placeholder={mode === 'commands' ? 'Type a command…' : 'Search backends, actions and help…'}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
        />
        <div
          id={`${prefix}-results`}
          role="listbox"
          aria-label="Results"
          className="commands-results"
        >
          {[{ label: 'Actions', entries: actions, offset: 0 }, { label: 'Guide', entries: guides, offset: actions.length }].filter(group => group.entries.length > 0).map(group => (
            <div key={group.label} role="group" aria-label={group.label}>
              {group.label === 'Guide' && <div className="commands-guide-heading">Guide</div>}
              {group.entries.map((command, localPosition) => {
            const position = group.offset + localPosition;
            const reason = disabledReason(command, availableContext);
            return (
              <div
                key={command.id}
                id={`${prefix}-option-${position}`}
                role="option"
                aria-label={command.title}
                aria-selected={position === index}
                aria-disabled={Boolean(reason)}
                aria-describedby={reason ? `${prefix}-reason-${position}` : undefined}
                onPointerMove={() => {
                  setActive(position);
                }}
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() => {
                  run(command);
                }}
              >
                <span>
                  <span>{command.title}</span>
                  <small>{command.summary ?? command.group}</small>
                  {reason && <small id={`${prefix}-reason-${position}`}>{reason}</small>}
                </span>
                {command.shortcut && <kbd>{shortcutLabel(command.shortcut)}</kbd>}
              </div>
            );
          })}
            </div>
          ))}
        </div>
        {results.length === 0 && <p role="status">No matching backends, actions or guide pages.</p>}
        <p className="commands-tip">↑ ↓ to navigate · Enter to run · Esc to close · &gt; actions · ? guide</p>
      </div>
    </div>,
    document.body,
  );
}
