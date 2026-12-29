import { create } from 'zustand';

import { useAuthStore } from '@features/auth';
import type { Notification } from '@features/notifications/types';
import type { NotificationChanges } from '@features/notifications/utils/applyChanges';
import { toast } from '@services/toast/toast';

type Changes = NotificationChanges &
  Readonly<{
    /** Hidden or read here, while the cached unread number still counts them. */
    uncountedIds: ReadonlySet<number>;
    /** The removed row that Undo can still bring back. The server does not know about it yet. */
    waitingId: number | null;
    /** Grows when a removed row comes back, so a row that slid away takes its place again. */
    restores: number;
  }>;

type ChangesActions = {
  markRead: (id: number) => void;
  markUnread: (id: number) => void;
  setReadUpTo: (id: number) => void;
  /** Hides a row until `takeWaiting` or `restore`. */
  hold: (notification: Readonly<Pick<Notification, 'id' | 'read'>>) => void;
  /** Whether this row still waits. After `true` it no longer does, so it is sent only once. */
  takeWaiting: (id: number) => boolean;
  restore: (id: number) => void;
  /** Hides a row that the server does not have any more. */
  hide: (id: number) => void;
  /** The cached unread number no longer counts this row. */
  setCounted: (id: number) => void;
  reset: () => void;
};

const NOTHING: Changes = {
  readIds: new Set(),
  readUpTo: 0,
  hiddenIds: new Set(),
  uncountedIds: new Set(),
  waitingId: null,
  restores: 0,
};

const withId = (ids: ReadonlySet<number>, id: number) => new Set([...ids, id]);
const withoutId = (ids: ReadonlySet<number>, id: number) =>
  new Set([...ids].filter((other) => other !== id));

/**
 * What the person did in the list, kept apart from the pages in the query cache. A page that loads
 * at the same moment therefore cannot undo it, and going back means forgetting one id.
 */
export const useChangesStore = create<Changes & ChangesActions>()((set, get) => ({
  ...NOTHING,

  markRead: (id) => {
    set(({ readIds, uncountedIds }) => ({
      readIds: withId(readIds, id),
      uncountedIds: withId(uncountedIds, id),
    }));
  },

  markUnread: (id) => {
    set(({ readIds, uncountedIds }) => ({
      readIds: withoutId(readIds, id),
      uncountedIds: withoutId(uncountedIds, id),
    }));
  },

  setReadUpTo: (id) => {
    set({ readUpTo: id });
  },

  hold: ({ id, read: isRead }) => {
    set(({ hiddenIds, uncountedIds }) => ({
      waitingId: id,
      hiddenIds: withId(hiddenIds, id),
      uncountedIds: isRead ? uncountedIds : withId(uncountedIds, id),
    }));
  },

  takeWaiting: (id) => {
    const isWaiting = get().waitingId === id;
    if (isWaiting) {
      set({ waitingId: null });
    }
    return isWaiting;
  },

  restore: (id) => {
    set(({ hiddenIds, uncountedIds, waitingId, restores }) => ({
      hiddenIds: withoutId(hiddenIds, id),
      uncountedIds: withoutId(uncountedIds, id),
      waitingId: waitingId === id ? null : waitingId,
      restores: restores + 1,
    }));
  },

  hide: (id) => {
    set(({ hiddenIds }) => ({ hiddenIds: withId(hiddenIds, id) }));
  },

  setCounted: (id) => {
    set(({ uncountedIds }) => ({ uncountedIds: withoutId(uncountedIds, id) }));
  },

  reset: () => {
    set(NOTHING);
  },
}));

// Nothing of one person may reach the next one, so this does not depend on a screen or a start step.
useAuthStore.subscribe(({ status, sessionVersion }, previous) => {
  if (status === 'signedIn' && sessionVersion === previous.sessionVersion) {
    return;
  }
  const { waitingId, reset } = useChangesStore.getState();
  reset();
  if (waitingId !== null) {
    // Its Undo is on the screen, and there is nothing left to bring back.
    toast.hide();
  }
});
