import { useState } from 'react';

import type { BackendStatus } from '../api/types';
import { LiveRequests } from './LiveRequests';
import { ServerLog } from './ServerLog';
import './traffic.css';

type Section = 'live' | 'log';

/**
 * Traffic (T17.D3): its own section list beside Live requests (T1) and the Server log (T3). Live requests stays
 * mounted while another section is open, so Pause, Clear and the filters keep their state.
 */
export function TrafficScreen({
  backend,
  onSettings,
  onOpenRequests,
}: Readonly<{ backend: BackendStatus; onSettings?: () => void; onOpenRequests?: () => void }>) {
  const [section, setSection] = useState<Section>('live');
  const [kept, setKept] = useState(0);
  const item = (id: Section, label: string, count?: number) => (
    <li>
      <button
        type="button"
        aria-current={section === id ? 'page' : undefined}
        onClick={() => {
          setSection(id);
        }}
      >
        <span>{label}</span>{' '}
        {count === undefined ? null : <span className="traffic-count">{count.toLocaleString()}</span>}
      </button>
    </li>
  );
  return (
    <div className="traffic">
      <nav className="traffic-sections" aria-label="Traffic sections">
        <p className="traffic-group" id="traffic-group-traffic">
          Traffic
        </p>
        <ul aria-labelledby="traffic-group-traffic">
          {item('live', 'Live requests', kept)}
          {item('log', 'Server log')}
        </ul>
        {onSettings === undefined ? null : (
          <>
            <p className="traffic-group" id="traffic-group-backend">
              Backend
            </p>
            <ul aria-labelledby="traffic-group-backend">
              <li>
                <button type="button" onClick={onSettings}>
                  Settings
                </button>
              </li>
            </ul>
          </>
        )}
      </nav>
      <div className="traffic-main" hidden={section !== 'live'}>
        <LiveRequests backend={backend} onKept={setKept} onOpenRequests={onOpenRequests} />
      </div>
      {section === 'log' ? (
        <div className="traffic-main">
          <ServerLog backend={backend} />
        </div>
      ) : null}
    </div>
  );
}
