/** The server log's levels, as the readable view names them. Debug and trace lines count as info. */
export type LogLevel = 'info' | 'warn' | 'error';
export type LevelFilter = 'all' | LogLevel;
export const LEVEL_FILTERS: readonly LevelFilter[] = ['all', 'info', 'warn', 'error'];
export const LEVEL_FILTER_NAMES: Record<LevelFilter, string> = { all: 'All', info: 'Info', warn: 'Warnings', error: 'Errors' };
/** The level as a shape and a word, so it never rests on colour alone. */
export const LEVEL_MARKS: Record<LogLevel, string> = { info: '●', warn: '▲', error: '■' };

/** One line of the engine's log, read for people. `raw` is the line exactly as the engine wrote it. */
export interface LogLine {
  /** Position in the log, oldest first; a stable key. */
  index: number;
  /** When the engine wrote it (epoch ms), or `null` for a line that carries no time. */
  at: number | null;
  level: LogLevel;
  message: string;
  /** The line's other fields, as "name: value" pairs. */
  details: string;
  raw: string;
}

/** Fields every pino line has, which say nothing about what happened. */
const PLAIN_FIELDS = new Set(['level', 'time', 'pid', 'hostname', 'name', 'msg', 'v']);
const MAX_VALUE = 160;

const asObject = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/** A pino level (number or label) as one of the three the view shows. */
function levelOf(value: unknown): LogLevel {
  if (typeof value === 'number') return value >= 50 ? 'error' : value >= 40 ? 'warn' : 'info';
  if (typeof value === 'string') {
    const word = value.toLowerCase();
    if (word === 'error' || word === 'fatal') return 'error';
    if (word === 'warn' || word === 'warning') return 'warn';
  }
  return 'info';
}

function valueText(value: unknown): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > MAX_VALUE ? `${text.slice(0, MAX_VALUE - 1)}…` : text;
}

/**
 * Reads one line of `engine.log`. The engine writes JSON lines (pino: `level`, `time`, `msg` and the fields it logged);
 * a line that is not JSON, such as what the process printed before the log file existed, is kept as its own message,
 * an error or a warning when it starts with that word.
 */
export function parseLogLine(raw: string, index: number): LogLine {
  let parsed: Record<string, unknown> | null;
  try {
    parsed = asObject(JSON.parse(raw));
  } catch {
    parsed = null;
  }
  if (parsed === null) {
    const text = raw.trim();
    const level: LogLevel = /^(error|fatal)\b/i.test(text) ? 'error' : /^warn(ing)?\b/i.test(text) ? 'warn' : 'info';
    return { index, at: null, level, message: text, details: '', raw };
  }
  const time = parsed.time;
  const at = typeof time === 'number' ? time : typeof time === 'string' && !Number.isNaN(Date.parse(time)) ? Date.parse(time) : null;
  const details = Object.entries(parsed)
    .filter(([name, value]) => !PLAIN_FIELDS.has(name) && value !== undefined)
    .map(([name, value]) => `${name}: ${valueText(value)}`)
    .join(' · ');
  const msg = typeof parsed.msg === 'string' ? parsed.msg : '';
  return { index, at, level: levelOf(parsed.level), message: msg === '' ? details : msg, details: msg === '' ? '' : details, raw };
}

/** The log read for people, newest first. */
export function readLog(lines: readonly string[]): LogLine[] {
  return lines
    .map((raw, index) => ({ raw, index }))
    .filter(({ raw }) => raw.trim() !== '')
    .map(({ raw, index }) => parseLogLine(raw, index))
    .reverse();
}

export function filterLog(lines: readonly LogLine[], level: LevelFilter, text: string): LogLine[] {
  const needle = text.trim().toLowerCase();
  return lines.filter(
    (line) =>
      (level === 'all' || line.level === level) &&
      (needle === '' || `${line.message}\n${line.details}`.toLowerCase().includes(needle)),
  );
}

export function countLevels(lines: readonly LogLine[]): Record<LogLevel, number> {
  const counts: Record<LogLevel, number> = { info: 0, warn: 0, error: 0 };
  for (const line of lines) counts[line.level] += 1;
  return counts;
}

/** A time as HH:MM:SS on the local clock. */
export function logClock(ms: number): string {
  const date = new Date(ms);
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map((part) => String(part).padStart(2, '0')).join(':');
}

const plural = (count: number, one: string, many: string): string => `${String(count)} ${count === 1 ? one : many}`;

/** The header's line: "120 lines · 4 warnings · 1 error", leaving out levels with none. */
export function logSummary(lines: readonly LogLine[]): string {
  const counts = countLevels(lines);
  return [
    plural(lines.length, 'line', 'lines'),
    ...(counts.warn > 0 ? [plural(counts.warn, 'warning', 'warnings')] : []),
    ...(counts.error > 0 ? [plural(counts.error, 'error', 'errors')] : []),
  ].join(' · ');
}

const LEVEL_KEY = 'mockyard.traffic.logLevel.v1';

/** The level filter picked last for this backend, so a "warnings only" view comes back. */
export function loadLevelFilter(backend: string, storage: Pick<Storage, 'getItem'> | null = safeStorage()): LevelFilter {
  try {
    const saved = asObject(JSON.parse(storage?.getItem(LEVEL_KEY) ?? 'null'))?.[backend];
    return LEVEL_FILTERS.find((level) => level === saved) ?? 'all';
  } catch {
    return 'all';
  }
}

export function saveLevelFilter(backend: string, level: LevelFilter, storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage()): void {
  if (storage === null) return;
  try {
    const saved = asObject(JSON.parse(storage.getItem(LEVEL_KEY) ?? 'null')) ?? {};
    const next = Object.fromEntries(Object.entries(saved).filter(([path]) => path !== backend));
    storage.setItem(LEVEL_KEY, JSON.stringify(level === 'all' ? next : { ...next, [backend]: level }));
  } catch {
    // The choice just isn't kept.
  }
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
