import { queryClient } from '@services/http/queryClient';
import { DEFAULT_APP_CONFIG, type AppConfig } from '@services/remote-config/appConfig';
import { APP_CONFIG_QUERY_KEY, fetchAppConfig } from '@services/remote-config/remoteConfig';

/**
 * Bootstrap step: fetches the remote config into the query cache (defaults on failure, never throws).
 * Always asks the server, so Retry on the maintenance screen does not read the old answer.
 */
export async function initRemoteConfig(): Promise<AppConfig> {
  const config = await queryClient.query({
    queryKey: APP_CONFIG_QUERY_KEY,
    queryFn: fetchAppConfig,
    staleTime: 0,
    // Without a connection a query waits for one, and the splash would stay until then.
    networkMode: 'always',
  });
  if (config === DEFAULT_APP_CONFIG) {
    // Not an answer of the server: `useAppConfig` asks again as soon as it can.
    await queryClient.invalidateQueries({ queryKey: APP_CONFIG_QUERY_KEY, refetchType: 'none' });
  }
  return config;
}
