import { create } from 'zustand';

import {
  DEFAULT_LOCK_AFTER,
  LOCK_AFTER_OPTIONS,
  type LockAfter,
} from '@features/app-lock/constants';
import { useAuthStore } from '@features/auth';
import { STORAGE_KEYS } from '@services/storage/keys';
import { storage } from '@services/storage/storage';

export type AppLockState = {
  /** Seconds away until the app locks, or `null` while the lock is off. */
  lockAfter: LockAfter | null;
  isLocked: boolean;
  /** The app was left, so its content is hidden until it is known whether to lock. */
  isCovered: boolean;
  /** The phone is asking for a face, a finger or its code. */
  isAsking: boolean;
  /** Goes up each time the lock screen should ask by itself. */
  askCount: number;
  /** Reads the setting and locks. Call it at start, once the session is known. */
  load: () => void;
  turnOn: () => void;
  turnOff: () => void;
  setLockAfter: (lockAfter: LockAfter) => void;
  setAsking: (isAsking: boolean) => void;
  open: () => void;
  leave: () => void;
  comeBack: (millisecondsAway: number) => void;
};

/** Seconds that a person needs at most to answer the phone's question. */
const LONGEST_QUESTION = 60;

function readLockAfter(): LockAfter | null {
  const stored = storage.getString(STORAGE_KEYS.lockAfter);
  // A value that is no choice still means that somebody turned the lock on.
  const known = LOCK_AFTER_OPTIONS.find((option) => String(option) === stored) ?? 0;
  return stored === undefined ? null : known;
}

const isSignedIn = () => useAuthStore.getState().status === 'signedIn';

/** When the app locks. It asks nobody and draws nothing, so all of it can be tested. */
export const useAppLockStore = create<AppLockState>()((set, get) => ({
  lockAfter: null,
  isLocked: false,
  isCovered: false,
  isAsking: false,
  askCount: 0,

  load: () => {
    const lockAfter = readLockAfter();
    set({
      lockAfter,
      isLocked: lockAfter !== null && isSignedIn(),
      isCovered: false,
      isAsking: false,
    });
  },

  turnOn: () => {
    get().setLockAfter(DEFAULT_LOCK_AFTER);
  },

  turnOff: () => {
    storage.remove(STORAGE_KEYS.lockAfter);
    set({ lockAfter: null, isLocked: false, isCovered: false });
  },

  setLockAfter: (lockAfter) => {
    storage.setString(STORAGE_KEYS.lockAfter, String(lockAfter));
    set({ lockAfter });
  },

  setAsking: (isAsking) => {
    set({ isAsking });
  },

  open: () => {
    set({ isLocked: false });
  },

  leave: () => {
    const { lockAfter, isAsking } = get();
    // The question of an old Android phone is a screen of its own. That is not leaving the app.
    if (lockAfter !== null && !isAsking && isSignedIn()) {
      set({ isCovered: true });
    }
  },

  comeBack: (millisecondsAway) => {
    const { lockAfter, isLocked, isCovered, askCount } = get();
    if (lockAfter === null || !isSignedIn()) {
      return;
    }
    // Without the cover the person left during the phone's question. A short time away can be the
    // question itself, so only a long one counts.
    const limit = isCovered ? lockAfter : Math.max(lockAfter, LONGEST_QUESTION);
    const wasLong = millisecondsAway >= limit * 1000;
    if (!isCovered && !wasLong) {
      return;
    }
    const shouldLock = isLocked || wasLong;
    set({
      isCovered: false,
      isLocked: shouldLock,
      askCount: shouldLock ? askCount + 1 : askCount,
    });
  },
}));
