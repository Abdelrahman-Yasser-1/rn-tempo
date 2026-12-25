import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  closeSupportMessage,
  getSupportMessage,
  listSupportMessages,
  MESSAGE_STATES,
  reopenSupportMessage,
} from 'api/contract/admin/support.ts';
import { SUPPORT_TOPICS } from 'api/contract/support.ts';

import { request } from '../../shared/api/request.ts';

export type MessageState = (typeof MESSAGE_STATES)[number];
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];
export type Filter = Readonly<{
  state: MessageState | undefined;
  topic: SupportTopic | undefined;
}>;

const START = 120;

/** The start of a message, for the list. Cut in text and not in CSS: a link is read out in full. */
export function startOf(message: string): string {
  // By what a reader sees as one sign, so that an emoji is never cut in half.
  const signs = Array.from(new Intl.Segmenter().segment(message), ({ segment }) => segment);
  return signs.length > START ? `${signs.slice(0, START).join('')}…` : message;
}

/** Reads the filter from the address. Open messages are the work to do, so they come without asking. */
export function filterOf(params: URLSearchParams): Filter {
  const state = params.get('state') ?? 'open';
  return {
    state: MESSAGE_STATES.find((one) => one === state),
    topic: SUPPORT_TOPICS.find((one) => one === params.get('topic')),
  };
}

export function useMessages({ state, topic }: Filter, page: number) {
  return useQuery({
    queryKey: ['support', 'list', state, topic, page],
    queryFn: ({ signal }) =>
      request(
        listSupportMessages,
        { query: { page, ...(state && { state }), ...(topic && { topic }) } },
        signal,
      ),
    placeholderData: keepPreviousData,
  });
}

export function useMessage(id: number) {
  return useQuery({
    queryKey: ['support', 'one', id],
    queryFn: ({ signal }) => request(getSupportMessage, { params: { id } }, signal),
  });
}

export function useMarkMessage(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (to: MessageState) =>
      request(to === 'done' ? closeSupportMessage : reopenSupportMessage, { params: { id } }),
    // Also after a failure: somebody else may have done the same a moment ago.
    onSettled: () => client.invalidateQueries({ queryKey: ['support'] }),
  });
}
