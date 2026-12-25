import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getSentNotification,
  listSentNotifications,
  takeBackNotification,
  type SentNotification,
} from 'api/contract/admin/notifications.ts';
import { DEFAULT_LOCALE, LOCALES, type Locale } from 'api/contract/content.ts';

import { request } from '../../shared/api/request.ts';

export type Texts = SentNotification['texts'];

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
