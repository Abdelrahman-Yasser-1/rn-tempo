/** What a message can be about. The same list as on the server. */
export const TOPICS = ['account', 'bug', 'idea', 'other'] as const;
export type Topic = (typeof TOPICS)[number];

/** The server refuses a longer message. */
export const MESSAGE_MAX_LENGTH = 2000;
/** From here on the form shows how many characters are used. */
export const MESSAGE_COUNTER_FROM = 1800;

/**
 * The first word of an article's slug is its group: `account-change-password`. These are the groups
 * with a name, in the order of the screen. Every other article is in the last group, `other`.
 */
export const NAMED_GROUPS = ['account', 'privacy', 'app'] as const;
export type GroupId = (typeof NAMED_GROUPS)[number] | 'other';

/** Pause in typing before the search runs and the number of answers is read out. */
export const SEARCH_DEBOUNCE_MS = 300;
