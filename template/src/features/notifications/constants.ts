/** Rows of one page of the list. */
export const NOTIFICATIONS_PAGE_SIZE = 20;

/** The list asks for the next page by itself when fewer rows than this are left after removing. */
export const MIN_ROWS_LEFT = 10;

/** How long Undo stays. Longer than other toasts, because it has to be read and reached. */
export const UNDO_MS = 6000;
/** The same after the action of a screen reader: finding a button by ear takes longer. */
export const UNDO_BY_EAR_MS = 20_000;
