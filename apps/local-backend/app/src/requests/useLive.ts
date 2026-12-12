import { useCallback, useEffect, useRef, useState } from 'react';

import type {
  RunnerLiveMessage,
  RunnerLiveOpen,
  RunnerLiveRead,
  RunnerLiveSession,
} from '../api/admin-api.gen';
import { adminGet, adminSend } from '../api/client';
import { useApi } from '../api/context';
import { errorMessage } from '../lib/errors';

import { lastSeq, mergeRead } from './live';

/** One tab's live connection, as the app last read it. */
export type LiveState = Readonly<{
  session?: RunnerLiveSession;
  messages: readonly RunnerLiveMessage[];
  /** Messages the engine no longer kept when the app read them. */
  dropped: number;
  /** The `seq` of the newest message read, so a cleared list does not fill again with old messages. */
  seen: number;
  opening: boolean;
  error: string | null;
}>;

const EMPTY: LiveState = { messages: [], dropped: 0, seen: 0, opening: false, error: null };

export type Live = Readonly<{
  /** The state of every tab that has opened a connection. */
  states: Readonly<Record<string, LiveState>>;
  state: (tab: string) => LiveState;
  connect: (tab: string, body: RunnerLiveOpen) => void;
  disconnect: (tab: string) => void;
  /** Sends text on an open WebSocket; answers why it failed, or `null`. */
  send: (tab: string, text: string) => Promise<string | null>;
  clear: (tab: string) => void;
  /** Closes the connections of tabs that are closed, and forgets them. */
  drop: (tabs: readonly string[]) => void;
}>;

const isOpen = (state: LiveState | undefined): boolean => state?.session?.state === 'open';

/**
 * Holds the live connections of the open request tabs (T17.E7). The engine keeps each connection; the app reads new
 * messages every `pollMs` while it is open, and closes it when the tab or the screen goes away.
 */
export function useLive(backend: string, pollMs = 500): Live {
  const api = useApi();
  const [states, setStates] = useState<Readonly<Record<string, LiveState>>>({});
  const latest = useRef(states);
  latest.current = states;
  const reading = useRef(new Set<string>());

  const change = useCallback((tab: string, next: (state: LiveState) => LiveState) => {
    setStates((previous) => ({ ...previous, [tab]: next(previous[tab] ?? EMPTY) }));
  }, []);

  const read = useCallback(
    async (tab: string, id: string) => {
      if (reading.current.has(tab)) return;
      reading.current.add(tab);
      try {
        const after = latest.current[tab]?.seen ?? 0;
        const result = await adminGet<RunnerLiveRead>(
          api,
          backend,
          `/runner/live/${encodeURIComponent(id)}?after=${String(after)}`,
        );
        change(tab, (state) =>
          state.session?.id !== id
            ? state
            : {
                ...state,
                session: result.session,
                messages: mergeRead(state.messages, result, state.seen),
                dropped: state.dropped + result.dropped,
                seen: Math.max(state.seen, lastSeq(result.messages)),
              },
        );
      } catch (error) {
        change(tab, (state) =>
          state.session?.id !== id || state.session.state !== 'open'
            ? state
            : {
                ...state,
                session: { ...state.session, state: 'closed' },
                error: errorMessage(error),
              },
        );
      } finally {
        reading.current.delete(tab);
      }
    },
    [api, backend, change],
  );

  useEffect(() => {
    const timer = setInterval(() => {
      for (const [tab, state] of Object.entries(latest.current))
        if (isOpen(state) && state.session !== undefined) void read(tab, state.session.id);
    }, pollMs);
    return () => {
      clearInterval(timer);
    };
  }, [pollMs, read]);

  const forget = useCallback(
    (id: string) => {
      void adminSend(api, backend, 'DELETE', `/runner/live/${encodeURIComponent(id)}`).catch(
        () => undefined,
      );
    },
    [api, backend],
  );

  // Connections still open when the screen goes away are closed, so the engine does not hold them.
  useEffect(
    () => () => {
      for (const state of Object.values(latest.current))
        if (isOpen(state) && state.session !== undefined) forget(state.session.id);
    },
    [forget],
  );

  const connect = useCallback(
    (tab: string, body: RunnerLiveOpen) => {
      const previous = latest.current[tab]?.session;
      if (previous?.state === 'open') forget(previous.id);
      change(tab, () => ({ ...EMPTY, opening: true }));
      adminSend<RunnerLiveSession>(api, backend, 'POST', '/runner/live', body).then(
        (session) => {
          change(tab, () => ({ ...EMPTY, session }));
          void read(tab, session.id);
        },
        (error: unknown) => {
          change(tab, () => ({ ...EMPTY, error: errorMessage(error) }));
        },
      );
    },
    [api, backend, change, forget, read],
  );

  const disconnect = useCallback(
    (tab: string) => {
      const session = latest.current[tab]?.session;
      if (session === undefined) return;
      // Read what arrived last, then let the engine forget the connection.
      void read(tab, session.id).finally(() => {
        forget(session.id);
        change(tab, (state) =>
          state.session?.id !== session.id
            ? state
            : {
                ...state,
                session: {
                  ...state.session,
                  state: 'closed',
                  closeReason: state.session.closeReason ?? 'Closed from the app.',
                },
              },
        );
      });
    },
    [change, forget, read],
  );

  const send = useCallback(
    async (tab: string, text: string): Promise<string | null> => {
      const session = latest.current[tab]?.session;
      if (session?.state !== 'open') return 'The connection is closed.';
      try {
        await adminSend<RunnerLiveMessage>(
          api,
          backend,
          'POST',
          `/runner/live/${encodeURIComponent(session.id)}/send`,
          { text },
        );
        await read(tab, session.id);
        return null;
      } catch (error) {
        return errorMessage(error);
      }
    },
    [api, backend, read],
  );

  const clear = useCallback(
    (tab: string) => {
      change(tab, (state) => ({ ...state, messages: [], dropped: 0 }));
    },
    [change],
  );

  const drop = useCallback(
    (tabs: readonly string[]) => {
      for (const tab of tabs) {
        const session = latest.current[tab]?.session;
        if (session?.state === 'open') forget(session.id);
      }
      setStates((previous) =>
        Object.fromEntries(Object.entries(previous).filter(([tab]) => !tabs.includes(tab))),
      );
    },
    [forget],
  );

  const state = useCallback((tab: string) => states[tab] ?? EMPTY, [states]);

  return { states, state, connect, disconnect, send, clear, drop };
}
