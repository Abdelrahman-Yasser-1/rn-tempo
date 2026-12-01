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
  theme,
  onTheme,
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
  theme: 'system' | 'light' | 'dark';
  onTheme: (theme: 'system' | 'light' | 'dark') => void;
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
    <div className="studio-header" data-tauri-drag-region="deep">
      <div className="studio-header-start">
        <div className="studio-history" role="group" aria-label={text.history}>
          <button type="button" aria-label={text.back} disabled={!canBack} onClick={onBack}>
            ‹
          </button>
          <button
            type="button"
            aria-label={text.forward}
            disabled={!canForward}
            onClick={onForward}
          >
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
            <Icon name={backend.state === 'running' ? 'stop' : 'play'} />
          </button>
        )}
        {qrSlot}
      </div>
      <button
        className="studio-search"
        type="button"
        aria-label={`${text.search} (${shortcutLabel({ key: 'k' })})`}
        onClick={onSearch}
      >
        <Icon name="search" />
        <span>{text.search}</span> <kbd>{shortcutLabel({ key: 'k' })}</kbd>
      </button>
      <div className="studio-header-end">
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
        <label className="studio-theme">
          <Icon name="theme" />
          <select
            aria-label={text.theme}
            value={theme}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'system' || value === 'light' || value === 'dark') onTheme(value);
            }}
          >
            <option value="system">{text.system}</option>
            <option value="light">{text.light}</option>
            <option value="dark">{text.dark}</option>
          </select>
        </label>
        {settingsSlot}
        {accountSlot}
      </div>
      {engine.error && <p role="alert">{engine.error.message}</p>}
    </div>
  );
}
