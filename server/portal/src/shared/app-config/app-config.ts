import { useQuery } from '@tanstack/react-query';
import { readAppConfig } from 'api/contract/admin/app-config.ts';

import { request } from '../api/request.ts';

export const APP_CONFIG_KEY = ['app-config'] as const;

export const fetchAppConfig = (signal?: AbortSignal) => request(readAppConfig, {}, signal);

export type AppConfig = Awaited<ReturnType<typeof fetchAppConfig>>;

/** What every phone reads. The settings and the flags are two pages of it. */
export function useAppConfig() {
  return useQuery({ queryKey: APP_CONFIG_KEY, queryFn: ({ signal }) => fetchAppConfig(signal) });
}
