import { useState } from 'react';
import { Platform } from 'react-native';

import { APP_VERSION } from '@config/constants';
import { useAppLockStore } from '@features/app-lock'; // @tempo-feature:app-lock
import { useAuthStatus } from '@features/auth';
import { openUrlSafe } from '@services/linking/linking';
import { useAppConfig } from '@services/remote-config/remoteConfig';
import { useStoreUrl } from '@services/remote-config/useStoreUrl';
import { STORAGE_KEYS } from '@services/storage/keys';
import { storage } from '@services/storage/storage';
import { versionCompare } from '@shared/utils/version';

/**
 * Whether to tell about a newer version, once for each version. It waits until somebody is signed
 * in, so it never covers the walkthrough or the sign-in form.
 */
export function useUpdateNotice() {
  const { data } = useAppConfig();
  const storeUrl = useStoreUrl();
  const isSignedIn = useAuthStatus() === 'signedIn';
  const isLocked = useAppLockStore((state) => state.isLocked); // @tempo-feature:app-lock
  const [answeredVersion, setAnsweredVersion] = useState(() =>
    storage.getString(STORAGE_KEYS.updateNoticeVersion),
  );
  const version = Platform.OS === 'ios' ? data?.latestVersion.ios : data?.latestVersion.android;
  const isNew =
    version !== undefined &&
    versionCompare(version, APP_VERSION) > 0 &&
    versionCompare(version, answeredVersion ?? APP_VERSION) > 0;

  const onLater = () => {
    if (version !== undefined) {
      storage.setString(STORAGE_KEYS.updateNoticeVersion, version);
      setAnsweredVersion(version);
    }
  };

  const onUpdate = () => {
    onLater();
    if (storeUrl !== undefined) {
      void openUrlSafe(storeUrl);
    }
  };

  const isVisible =
    isSignedIn &&
    !isLocked && // @tempo-feature:app-lock
    isNew &&
    storeUrl !== undefined;

  return { isVisible, version, onLater, onUpdate };
}
