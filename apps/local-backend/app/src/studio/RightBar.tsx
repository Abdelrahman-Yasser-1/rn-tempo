import { useId, useRef } from 'react';
import type { BackendStatus } from '../api/types';
import { EmptyState } from '../components';
import { addressRows } from '../lib/addresses';
import { copy, rightBarText as text } from './labels';
import { RIGHT_PANELS } from './projectStore';
import type { RightPanel } from './projectStore';

export function RightBar({
  backend,
  panel,
  onPanel,
}: Readonly<{ backend: BackendStatus; panel: RightPanel; onPanel: (panel: RightPanel) => void }>) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const url = backend.state === 'running' ? addressRows(backend, null)[0]?.url : null;
  return (
    <aside className="studio-rightbar" aria-label={text.context}>
      <div role="tablist" aria-label={text.panels} className="studio-context-tabs">
        {RIGHT_PANELS.map((name, index) => (
          <button
            key={name}
            ref={(element) => {
              refs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`${id}-${name}`}
            aria-controls={`${id}-panel`}
            aria-selected={panel === name}
            tabIndex={panel === name ? 0 : -1}
            onClick={() => {
              onPanel(name);
            }}
            onKeyDown={(event) => {
              let next: number | undefined;
              if (event.key === 'ArrowRight') next = (index + 1) % RIGHT_PANELS.length;
              if (event.key === 'ArrowLeft')
                next = (index + RIGHT_PANELS.length - 1) % RIGHT_PANELS.length;
              if (event.key === 'Home') next = 0;
              if (event.key === 'End') next = RIGHT_PANELS.length - 1;
              const target = next === undefined ? undefined : RIGHT_PANELS[next];
              if (target && next !== undefined) {
                event.preventDefault();
                onPanel(target);
                refs.current[next]?.focus();
              }
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${panel}`} tabIndex={0}>
        {panel === 'Info' ? (
          <dl className="studio-info">
            <dt>{text.project}</dt>
            <dd>{backend.name}</dd>
            <dt>{text.path}</dt>
            <dd>
              <code>{backend.path}</code>
            </dd>
            <dt>{text.url}</dt>
            <dd>{url ? <code>{url}</code> : text.notRunning}</dd>
          </dl>
        ) : (
          <EmptyState title={panel} text={copy.later} />
        )}
      </div>
    </aside>
  );
}
