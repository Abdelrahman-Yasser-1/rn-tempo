import { useCallback } from 'react';

import { logout } from '@features/auth/api/auth.api';
import { useAuthStore } from '@features/auth/store/auth.store';
import { logError } from '@services/logger/logger';
import { tokenStore } from '@services/secure-storage/tokenStore';

/**
 * Signs out: clears tokens and the query cache, and the navigator then shows Login. The server hears
 * about it in the background, so signing out also works at once without a connection.
 */
export function useLogout() {
  return useCallback(async () => {
    const accessToken = tokenStore.getAccessToken();
    const refreshToken = tokenStore.getRefreshToken();
    const signingOut = useAuthStore.getState().signOut();
    if (accessToken !== null && refreshToken !== null) {
      logout({ accessToken, refreshToken }).catch((error: unknown) => {
        logError('The server did not end the session', error);
      });
    }
    await signingOut;
  }, []);
}
