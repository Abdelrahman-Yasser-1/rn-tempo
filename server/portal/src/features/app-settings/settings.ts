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

/** `newest`, with only the values that differ between `before` and `after`. */
function apply<Group extends object>(before: Group, after: Group, newest: Group): Group {
  const result = { ...newest };
  for (const key of Object.keys({ ...before, ...after }) as (keyof Group)[]) {
    if (before[key] !== after[key]) {
      result[key] = after[key];
    }
  }
  return result;
}

/**
 * The API replaces all settings at once. Only what was changed here may differ from the newest state, or
 * this page would undo what somebody else saved while it was open.
 */
export const merge = (before: Settings, after: Settings, newest: Settings): Settings => ({
  minSupportedVersion: apply(
    before.minSupportedVersion,
    after.minSupportedVersion,
    newest.minSupportedVersion,
  ),
  latestVersion: apply(before.latestVersion, after.latestVersion, newest.latestVersion),
  maintenance: apply(before.maintenance, after.maintenance, newest.maintenance),
  storeUrls: apply(before.storeUrls, after.storeUrls, newest.storeUrls),
});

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
