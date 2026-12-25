import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getAudience,
  getSentNotification,
  listSentNotifications,
  sendNotification,
  takeBackNotification,
  type SentNotification,
} from 'api/contract/admin/notifications.ts';
import { DEFAULT_LOCALE, LOCALES, type Locale } from 'api/contract/content.ts';
import type { z } from 'zod';

import { request } from '../../shared/api/request.ts';

export type Texts = SentNotification['texts'];
export type NewNotification = z.output<NonNullable<typeof sendNotification.body>>;

/** The text of a language, or the English one: the app chooses in the same way. */
export const textIn = (texts: Texts, locale: Locale) => texts[locale] ?? texts[DEFAULT_LOCALE];

/** The title in the language of the portal, for a list. */
export function titleIn(texts: Texts, language: string): string {
  const locale = LOCALES.find((one) => one === language) ?? DEFAULT_LOCALE;
  return textIn(texts, locale)?.title ?? '';
}

export function useNotifications(page: number) {
  return useQuery({
    queryKey: ['notifications', 'list', page],
    queryFn: ({ signal }) => request(listSentNotifications, { query: { page } }, signal),
    placeholderData: keepPreviousData,
  });
}

export function useNotification(id: number) {
  return useQuery({
    queryKey: ['notifications', 'one', id],
    queryFn: ({ signal }) => request(getSentNotification, { params: { id } }, signal),
  });
}

export function useTakeBack(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => request(takeBackNotification, { params: { id } }),
    // Also after a failure: somebody else may have taken it back in the meantime.
    onSettled: () => client.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

/** How many people get it now. Never from the cache: somebody may have registered since. */
export function useAudience({ topic, to }: Pick<NewNotification, 'topic' | 'to'>) {
  return useQuery({
    queryKey: ['notifications', 'audience', topic, to],
    queryFn: ({ signal }) =>
      request(getAudience, { query: to === null ? { topic } : { topic, to } }, signal),
    gcTime: 0,
  });
}

export function useSend() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: NewNotification) => request(sendNotification, { body }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['notifications', 'list'] }),
  });
}
