import { useState } from 'react';

import type { BackendStatus } from '../api/types';
import { LiveRequests } from './LiveRequests';
import { SendToApp } from './SendToApp';
import { ServerLog } from './ServerLog';
import './traffic.css';

type Section = 'live' | 'log' | 'send';

/**
 * Traffic (T17.D3): its own section list beside Live requests (T1), the Server log (T3) and Send to app (T4). Live
 * requests stays mounted while another section is open, so Pause, Clear and the filters keep their state, and Send to
 * app stays mounted once opened, so what was sent from it stays listed.
 */
export function TrafficScreen({
  backend,
  onSettings,
  onOpenRequests,
}: Readonly<{ backend: BackendStatus; onSettings?: () => void; onOpenRequests?: () => void }>) {
  const [section, setSection] = useState<Section>('live');
  const [kept, setKept] = useState(0);
  const [sendOpened, setSendOpened] = useState(false);
  const item = (id: Section, label: string, count?: number) => (
    <li>
      <button
        type="button"
        aria-current={section === id ? 'page' : undefined}
        onClick={() => {
          setSection(id);
          if (id === 'send') setSendOpened(true);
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
        <p className="traffic-group" id="traffic-group-send">
          Send
        </p>
        <ul aria-labelledby="traffic-group-send">{item('send', 'Send to app')}</ul>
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
      {sendOpened ? (
        <div className="traffic-main" hidden={section !== 'send'}>
          <SendToApp backend={backend} onSettings={onSettings} />
        </div>
      ) : null}
      {section === 'log' ? (
        <div className="traffic-main">
          <ServerLog backend={backend} />
        </div>
      ) : null}
    </div>
  );
}
