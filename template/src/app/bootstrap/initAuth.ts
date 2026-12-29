import { useAuthStore, UserSchema } from '@features/auth';
import { normalizeError } from '@services/http/errors';
import { request } from '@services/http/request';
import { logger } from '@services/logger/logger';
import { tokenStore } from '@services/secure-storage/tokenStore';
import { STORAGE_KEYS } from '@services/storage/keys';
import { storage } from '@services/storage/storage';

/**
 * Bootstrap steps 4-5: hydrate tokens from the keychain, then derive the session. With a token we
 * confirm it via `/auth/me`; without one (or when the server rejects it) the user is signed out.
 * A transient failure (offline, timeout, 5xx) keeps the tokens and enters the app signed in with
 * no user yet, so being offline at launch does not log anyone out; screens refetch the user.
 */
export async function initAuth(): Promise<void> {
  const { signIn, signOut, sessionVersion } = useAuthStore.getState();
  try {
    // iOS keeps Keychain items after an uninstall while MMKV is wiped, so a missing marker means a
    // fresh install: drop any stale tokens before they can sign the previous user in.
    if (storage.getBoolean(STORAGE_KEYS.installMarker) !== true) {
      await tokenStore.clear();
      logger.info('First launch after install: cleared stale keychain tokens');
      storage.setBoolean(STORAGE_KEYS.installMarker, true);
    }
    await tokenStore.hydrate();
  } catch (error) {
    logger.warn('Could not read tokens from the keychain', error);
  }

  if (sessionVersion !== useAuthStore.getState().sessionVersion) {
    return;
  }
  const accessToken = tokenStore.getAccessToken();
  const refreshToken = tokenStore.getRefreshToken();
  if (accessToken === null || refreshToken === null) {
    await signOut();
    return;
  }

  try {
    const user = await request({ url: '/auth/me' }, UserSchema);
    if (sessionVersion !== useAuthStore.getState().sessionVersion) {
      return;
    }
    // Tokens may have been refreshed during the call; read them again.
    await signIn(
      {
        accessToken: tokenStore.getAccessToken() ?? accessToken,
        refreshToken: tokenStore.getRefreshToken() ?? refreshToken,
      },
      user,
    );
  } catch (error) {
    if (sessionVersion !== useAuthStore.getState().sessionVersion) {
      return;
    }
    const { code } = normalizeError(error);
    if (code === 'UNAUTHORIZED' || code === 'FORBIDDEN') {
      await signOut();
      return;
    }
    logger.warn('Session check failed, continuing with stored tokens', error);
    useAuthStore.setState({ status: 'signedIn', user: null });
  }
}
