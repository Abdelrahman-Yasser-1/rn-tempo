import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateAppConfig } from 'api/contract/admin/app-config.ts';

import { request } from '../../shared/api/request.ts';
import {
  APP_CONFIG_KEY,
  fetchAppConfig,
  type AppConfig,
} from '../../shared/app-config/app-config.ts';

export const PLATFORMS = ['ios', 'android'] as const;
export type Platform = (typeof PLATFORMS)[number];

const GROUPS = ['minSupportedVersion', 'latestVersion', 'maintenance', 'storeUrls'] as const;
export type Settings = Pick<AppConfig, (typeof GROUPS)[number]>;

const isSame = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

export const hasChanged = (before: Settings, after: Settings): boolean =>
  GROUPS.some((group) => !isSame(before[group], after[group]));

/**
 * The API replaces all settings at once. Only what was changed here may differ from the newest state, or
 * this page would undo what somebody else saved while it was open.
 */
export function merge(before: Settings, after: Settings, newest: Settings): Settings {
  const pick = <Group extends keyof Settings>(group: Group): Settings[Group] =>
    isSame(before[group], after[group]) ? newest[group] : after[group];
  return {
    minSupportedVersion: pick('minSupportedVersion'),
    latestVersion: pick('latestVersion'),
    maintenance: pick('maintenance'),
    storeUrls: pick('storeUrls'),
  };
}

export type ShutOut = { closes: boolean; platforms: readonly Platform[] };

/** Who can use the app now, and cannot after this change. */
export function whoIsShutOut(before: Settings, after: Settings): ShutOut {
  return {
    closes: after.maintenance.enabled && !before.maintenance.enabled,
    platforms: PLATFORMS.filter(
      (platform) =>
        compare(after.minSupportedVersion[platform], before.minSupportedVersion[platform]) > 0,
    ),
  };
}

const VERSION = /^\d+\.\d+\.\d+$/;
export const isVersion = (text: string): boolean => VERSION.test(text);

function compare(one: string, other: string): number {
  const [a, b] = [one, other].map((version) => version.split('.').map(Number));
  const index = a?.findIndex((part, at) => part !== b?.[at]) ?? -1;
  return index < 0 ? 0 : (a?.[index] ?? 0) - (b?.[index] ?? 0);
}

export function useSaveSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ before, after }: { before: Settings; after: Settings }) => {
      const newest = await fetchAppConfig();
      return request(updateAppConfig, { body: merge(before, after, newest) });
    },
    onSuccess: (saved) => {
      client.setQueryData(APP_CONFIG_KEY, saved);
      void client.invalidateQueries({ queryKey: ['overview'] });
    },
  });
}
