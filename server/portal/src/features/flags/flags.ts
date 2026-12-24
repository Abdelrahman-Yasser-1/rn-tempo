import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateFlags } from 'api/contract/admin/app-config.ts';

import { request } from '../../shared/api/request.ts';
import { APP_CONFIG_KEY, fetchAppConfig } from '../../shared/app-config/app-config.ts';

export type Flags = Readonly<Record<string, boolean>>;
/** What was changed here: a new value, or `null` for a flag that goes. */
export type FlagChanges = ReadonlyMap<string, boolean | null>;

export function applyChanges(flags: Flags, changes: FlagChanges): Flags {
  const result = new Map<string, boolean>(Object.entries(flags));
  for (const [name, value] of changes) {
    if (value === null) {
      result.delete(name);
    } else {
      result.set(name, value);
    }
  }
  return Object.fromEntries(result);
}

export function useSaveFlags() {
  const client = useQueryClient();
  return useMutation({
    // The API replaces the whole list. Start from the newest one, or a flag that somebody added in the
    // meantime would disappear.
    mutationFn: async (changes: FlagChanges) => {
      const { flags } = await fetchAppConfig();
      return request(updateFlags, { body: { flags: applyChanges(flags, changes) } });
    },
    onSuccess: (saved) => {
      client.setQueryData(APP_CONFIG_KEY, saved);
      void client.invalidateQueries({ queryKey: ['overview'] });
    },
  });
}
