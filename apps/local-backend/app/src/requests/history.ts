import type { RunnerHistoryEntry, RunnerRequest } from '../api/admin-api.gen';

/** The status filter of History (R11). */
export type StatusFilter = 'any' | 'ok' | 'redirect' | 'errors' | 'none';

export const STATUS_FILTERS: readonly { id: StatusFilter; label: string }[] = [
  { id: 'any', label: 'Any status' },
  { id: 'ok', label: '2xx' },
  { id: 'redirect', label: '3xx' },
  { id: 'errors', label: '4xx and 5xx' },
  { id: 'none', label: 'No answer' },
];

export type HistoryFilter = Readonly<{
  text: string;
  /** A method, or '' for any. */
  method: string;
  status: StatusFilter;
  /** An environment's name, '' for any, or NO_ENVIRONMENT for sends without one. */
  environment: string;
}>;

export const NO_ENVIRONMENT = '\u0000none';

export const EMPTY_FILTER: HistoryFilter = { text: '', method: '', status: 'any', environment: '' };

/** The body as text, for the search and the detail card: JSON and text as written, form fields as lines. */
export function bodyText(request: RunnerRequest): string {
  const body = request.body;
  if (body === undefined) return '';
  if (body.kind === 'form')
    return body.fields
      .map((field) => `${field.name}: ${'value' in field ? field.value : `@${field.file}`}`)
      .join('\n');
  if (body.kind === 'file') return `@${body.file}`;
  if (body.kind === 'graphql')
    return body.variables === undefined || body.variables.trim() === ''
      ? body.query
      : `${body.query}\n\n${body.variables}`;
  return body.text;
}

const matchesStatus = (entry: RunnerHistoryEntry, status: StatusFilter): boolean => {
  if (status === 'any') return true;
  if (entry.status === undefined) return status === 'none';
  if (status === 'ok') return entry.status < 300;
  if (status === 'redirect') return entry.status >= 300 && entry.status < 400;
  if (status === 'errors') return entry.status >= 400;
  return false;
};

/** The sends that pass every filter, newest first as the engine keeps them. */
export function filterHistory(
  entries: readonly RunnerHistoryEntry[],
  filter: HistoryFilter,
): RunnerHistoryEntry[] {
  const text = filter.text.trim().toLowerCase();
  return entries.filter((entry) => {
    if (filter.method !== '' && entry.request.method !== filter.method) return false;
    if (!matchesStatus(entry, filter.status)) return false;
    if (filter.environment === NO_ENVIRONMENT) {
      if (entry.environment !== undefined) return false;
    } else if (filter.environment !== '' && entry.environment !== filter.environment) return false;
    if (text === '') return true;
    return (
      entry.request.url.toLowerCase().includes(text) ||
      bodyText(entry.request).toLowerCase().includes(text)
    );
  });
}

/** The methods and environments the sends used, for the filters' lists. */
export function historyChoices(entries: readonly RunnerHistoryEntry[]): {
  methods: string[];
  environments: string[];
  withoutEnvironment: boolean;
} {
  const methods = new Set<string>();
  const environments = new Set<string>();
  let withoutEnvironment = false;
  for (const entry of entries) {
    methods.add(entry.request.method);
    if (entry.environment === undefined) withoutEnvironment = true;
    else environments.add(entry.environment);
  }
  return {
    methods: [...methods].sort(),
    environments: [...environments].sort((a, b) => a.localeCompare(b)),
    withoutEnvironment,
  };
}

/** A stable key for a send: the time and what was sent. */
export const historyKey = (entry: RunnerHistoryEntry): string =>
  `${entry.at} ${entry.request.method} ${entry.request.url}`;

/** When it was sent: the time today, "Yesterday", or the date. */
export function sentAt(at: string, now: Date = new Date()): string {
  const sent = new Date(at);
  const day = (value: Date) => value.toDateString();
  if (day(sent) === day(now))
    return sent.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day(sent) === day(yesterday)) return 'Yesterday';
  return sent.toLocaleDateString();
}

/** How many sends the engine keeps per backend. */
export const HISTORY_CAP = 200;
