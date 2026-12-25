import { Platform } from 'react-native';

import { useAppConfig } from './remoteConfig';

/** The page of the app in this phone's store, or `undefined` while the app has none. */
export function useStoreUrl(): string | undefined {
  const { data } = useAppConfig();
  const url = Platform.OS === 'ios' ? data?.storeUrls.ios : data?.storeUrls.android;
  return url === '' ? undefined : url;
}
