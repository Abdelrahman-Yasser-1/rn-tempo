import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { BackendStatus } from '../api/types';
import { Popover, EmptyState, Tooltip } from '../components';
import { shortcutLabel } from '../commands/registry';
import { Icon } from './Icon';
import { copy, headerText as text } from './labels';
import { HOME } from './projectStore';
import { useEngineActions } from './useEngineActions';

export function Header({
  backend,
  tone,
  onToggleTheme,
  backends,
  onSelect,
  onBack,
  onForward,
  canBack,
  canForward,
  onSearch,
  canManage,
  qrSlot,
  settingsSlot,
  accountSlot,
}: Readonly<{
  backend?: BackendStatus;
  tone: 'light' | 'dark';
  onToggleTheme: () => void;
  backends: readonly BackendStatus[];
  onSelect: (path: string) => void;
  onBack: () => void;
  onForward: () => void;
  canBack: boolean;
  canForward: boolean;
  onSearch: () => void;
  canManage: boolean;
  qrSlot?: ReactNode;
  settingsSlot?: ReactNode;
  accountSlot?: ReactNode;
}>) {
  const [notifications, setNotifications] = useState(false);
  const notificationButton = useRef<HTMLButtonElement>(null);
  const engine = useEngineActions();
  return (
    <div className="studio-header">
      <div className="studio-history" role="group" aria-label={text.history}>
        <button type="button" aria-label={text.back} disabled={!canBack} onClick={onBack}>
          ‹
        </button>
        <button type="button" aria-label={text.forward} disabled={!canForward} onClick={onForward}>
          ›
        </button>
      </div>
      <select
        aria-label={text.switcher}
        value={backend?.path ?? HOME}
        onChange={(event) => {
          onSelect(event.target.value);
        }}
      >
        <option value={HOME}>{text.home}</option>
        {backends.map((project) => (
          <option key={project.path} value={project.path}>
            {project.name}
          </option>
        ))}
      </select>
      {backend && canManage && (
        <button
          type="button"
          aria-label={backend.state === 'running' ? text.stopProject : text.startProject}
          disabled={engine.isPending || backend.state === 'starting'}
          onClick={() => {
            engine.mutate({
              kind: backend.state === 'running' ? 'stop' : 'start',
              paths: [backend.path],
            });
          }}
        >
          {backend.state === 'running' ? text.stop : text.start}
        </button>
      )}
      {qrSlot}
      <button
        className="studio-search"
        type="button"
        aria-label={`${text.search} (${shortcutLabel({ key: 'k' })})`}
        onClick={onSearch}
      >
        {text.search} <kbd>{shortcutLabel({ key: 'k' })}</kbd>
      </button>
      <Tooltip text={copy.shareReason} disabledReason={copy.shareReason}>
        <button type="button" disabled>
          {text.share}
        </button>
      </Tooltip>
      <button
        ref={notificationButton}
        type="button"
        aria-label={text.notifications}
        aria-expanded={notifications}
        aria-haspopup="dialog"
        onClick={() => {
          setNotifications(!notifications);
        }}
      >
        <Icon name="bell" />
      </button>
      <Popover
        open={notifications}
        anchorRef={notificationButton}
        label={text.notifications}
        onClose={() => {
          setNotifications(false);
        }}
      >
        <EmptyState title={text.noNotifications} text={text.notificationHint} />
      </Popover>
      <button
        type="button"
        aria-label={text.theme}
        aria-pressed={tone === 'dark'}
        onClick={() => {
          onToggleTheme();
        }}
      >
        <Icon name="theme" />
      </button>
      {settingsSlot}
      {accountSlot}
      {engine.error && <p role="alert">{engine.error.message}</p>}
    </div>
  );
}
