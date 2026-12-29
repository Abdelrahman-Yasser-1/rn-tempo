import { create } from 'zustand';

import type { User } from '@features/auth/types';
import { queryClient } from '@services/http/queryClient';
import { tokenStore, type AuthTokens } from '@services/secure-storage/tokenStore';

export type AuthStatus = 'unknown' | 'signedIn' | 'signedOut';

export type AuthState = {
  /** Changes at sign-in and sign-out so late writes cannot populate a later session. */
  sessionVersion: number;
  status: AuthStatus;
  user: User | null;
  /** Deep link opened while signed out; resumed after login (contract C12). */
  pendingLink: string | null;
  signIn: (tokens: AuthTokens, user: User) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: User) => void;
  setPendingLink: (link: string | null) => void;
};

// Deliberately not persisted: status is derived at bootstrap from the keychain token + /auth/me,
// and tokens live only in the token store (never in Zustand or MMKV).
export const useAuthStore = create<AuthState>()((set, get) => ({
  sessionVersion: 0,
  status: 'unknown',
  user: null,
  pendingLink: null,

  signIn: async (tokens, user) => {
    if (get().status === 'signedIn') {
      queryClient.clear();
    }
    const sessionVersion = tokenStore.beginSession();
    set({ sessionVersion });
    await tokenStore.setTokens(tokens);
    if (sessionVersion === tokenStore.getSessionVersion()) {
      set({ status: 'signedIn', user });
    }
  },

  signOut: async () => {
    // State first so navigation leaves protected screens immediately, then wipe secrets and caches.
    const clearing = tokenStore.clear();
    set({
      sessionVersion: tokenStore.getSessionVersion(),
      status: 'signedOut',
      user: null,
      pendingLink: null,
    });
    queryClient.clear();
    await clearing;
  },

  setUser: (user) => {
    set({ user });
  },

  setPendingLink: (link) => {
    set({ pendingLink: link });
  },
}));
