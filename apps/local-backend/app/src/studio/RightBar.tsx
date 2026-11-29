import { useId, useRef } from 'react';
import type { BackendStatus } from '../api/types';
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../api/context';
import { atLeast } from '../api/team';
import { useMe, useRoleOn } from '../hooks/team';
import { keys } from '../hooks/lb';
import { Icon } from './Icon';
import { useEngineActions } from './useEngineActions';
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
  const api = useApi();
  const me = useMe();
  const role = useRoleOn(backend.path);
  const engine = useEngineActions();
  const running = backend.state === 'running';
  const certs = useQuery({
    queryKey: keys.admin(backend.path, 'certs'),
    queryFn: () => api.certInfo(backend.path),
    enabled: running && api.team === null,
  });
  const urls = !running
    ? []
    : api.team === null
      ? addressRows(backend, certs.data?.lan ?? null)
      : [
          {
            label: text.publicApi,
            url: `${me.data?.publicOrigin ?? window.location.origin}/b/${backend.path}`,
          },
        ];
  return (
    <aside className="studio-rightbar" aria-label={text.context}>
      <div
        role="tablist"
        aria-label={text.panels}
        aria-orientation="vertical"
        className="studio-context-tabs"
      >
        {RIGHT_PANELS.map((name, index) => (
          <button
            key={name}
            ref={(element) => {
              refs.current[index] = element;
            }}
            type="button"
            role="tab"
            aria-label={name}
            title={name}
            id={`${id}-${name}`}
            aria-controls={`${id}-panel`}
            aria-selected={panel === name}
            tabIndex={panel === name ? 0 : -1}
            onClick={() => {
              onPanel(name);
            }}
            onKeyDown={(event) => {
              let next: number | undefined;
              if (event.key === 'ArrowRight' || event.key === 'ArrowDown')
                next = (index + 1) % RIGHT_PANELS.length;
              if (event.key === 'ArrowLeft' || event.key === 'ArrowUp')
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
            <Icon
              name={
                { Info: 'info', Code: 'code', Variables: 'sliders', Docs: 'file', Agent: 'agent' }[
                  name
                ]
              }
            />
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
            <dt>{text.state}</dt>
            <dd>{backend.state}</dd>
            <dt>{text.url}</dt>
            <dd>
              {running ? (
                <ul className="plain">
                  {urls.map((row) => (
                    <li key={row.label}>
                      <small>{row.label}</small>
                      <br />
                      {row.url ? <code>{row.url}</code> : row.note}
                    </li>
                  ))}
                </ul>
              ) : (
                text.notRunning
              )}
            </dd>
            {atLeast(role, 'admin') && (
              <dd>
                <button
                  type="button"
                  disabled={engine.isPending || backend.state === 'starting'}
                  onClick={() => {
                    engine.mutate({ kind: running ? 'stop' : 'start', paths: [backend.path] });
                  }}
                >
                  {running ? text.stop : text.start}
                </button>
              </dd>
            )}
            {engine.error && <dd role="alert">{engine.error.message}</dd>}
          </dl>
        ) : (
          <EmptyState title={panel} text={copy.later} />
        )}
      </div>
    </aside>
  );
}
