import { queryClient } from '@services/http/queryClient';
import type { AppConfig } from '@services/remote-config/appConfig';
import { APP_CONFIG_QUERY_KEY, fetchAppConfig } from '@services/remote-config/remoteConfig';

/**
 * Bootstrap step: fetches the remote config into the query cache (defaults on failure, never throws).
 * Always asks the server, so Retry on the maintenance screen does not read the old answer.
 */
export function initRemoteConfig(): Promise<AppConfig> {
  return queryClient.query({
    queryKey: APP_CONFIG_QUERY_KEY,
    queryFn: fetchAppConfig,
    staleTime: 0,
  });
}
