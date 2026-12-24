import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listContentTypes, type Field } from 'api/contract/admin/content-types.ts';
import {
  addEntry,
  listEntries,
  listVersions,
  publishEntry,
  readEntry,
  readVersion,
  removeEntry,
  restoreEntry,
  saveEntry,
  unpublishEntry,
} from 'api/contract/admin/content.ts';
import type { z } from 'zod';

import { request } from '../../shared/api/request.ts';

export type Entry = z.output<typeof readEntry.response>;
export type ContentType = z.output<typeof listContentTypes.response>['items'][number];

export const TYPES_KEY = ['content', 'types'] as const;
const entryKey = (id: number) => ['content', 'one', id] as const;

export function useContentTypes() {
  return useQuery({
    queryKey: TYPES_KEY,
    queryFn: ({ signal }) => request(listContentTypes, {}, signal),
  });
}

export function useEntries(type: string, page: number) {
  return useQuery({
    queryKey: ['content', 'list', type, page],
    queryFn: ({ signal }) =>
      request(listEntries, { query: { page, ...(type ? { type } : {}) } }, signal),
    placeholderData: keepPreviousData,
  });
}

/** The entry together with the fields of its type: the editor needs both. */
export function useEntry(id: number) {
  return useQuery({
    queryKey: entryKey(id),
    queryFn: async ({ signal }): Promise<{ entry: Entry; fields: readonly Field[] }> => {
      const [entry, { items }] = await Promise.all([
        request(readEntry, { params: { id } }, signal),
        request(listContentTypes, {}, signal),
      ]);
      return { entry, fields: items.find(({ name }) => name === entry.type)?.fields ?? [] };
    },
  });
}

export function useVersions(id: number, page: number) {
  return useQuery({
    queryKey: ['content', 'versions', id, page],
    queryFn: ({ signal }) => request(listVersions, { params: { id }, query: { page } }, signal),
    placeholderData: keepPreviousData,
  });
}

export function useVersion(id: number, number: number) {
  return useQuery({
    queryKey: ['content', 'version', id, number],
    queryFn: ({ signal }) => request(readVersion, { params: { id, number } }, signal),
  });
}

export function useAddEntry() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { type: string; slug: string }) =>
      request(addEntry, { body: { ...body, values: {} } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['content'] }),
  });
}

export type Change =
  | { action: 'save'; version: number; values: Entry['values'] }
  | { action: 'publish'; version: number; publishAt: string | null; expireAt: string | null }
  | { action: 'restore'; version: number; number: number }
  | { action: 'unpublish' };

/** Everything that changes one entry. Each of them answers with the entry as it is now. */
export function useChangeEntry(id: number) {
  const client = useQueryClient();
  const params = { id };
  return useMutation({
    mutationFn: (change: Change): Promise<Entry> => {
      switch (change.action) {
        case 'save': {
          const { version, values } = change;
          return request(saveEntry, { params, body: { version, values } });
        }
        case 'publish': {
          const { version, publishAt, expireAt } = change;
          return request(publishEntry, { params, body: { version, publishAt, expireAt } });
        }
        case 'restore': {
          const { version, number } = change;
          return request(restoreEntry, { params, body: { version, number } });
        }
        case 'unpublish':
          return request(unpublishEntry, { params });
      }
    },
    onSuccess: (entry) => {
      client.setQueryData<{ entry: Entry; fields: readonly Field[] }>(
        entryKey(id),
        (old) => old && { ...old, entry },
      );
    },
    // Also after a failure: somebody else may have changed the entry in the meantime.
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['content'] }),
        client.invalidateQueries({ queryKey: ['overview'] }),
      ]);
    },
  });
}

export function useRemoveEntry(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => request(removeEntry, { params: { id } }),
    onSuccess: () => {
      client.removeQueries({ queryKey: entryKey(id) });
      return client.invalidateQueries({ queryKey: ['content', 'list'] });
    },
  });
}
