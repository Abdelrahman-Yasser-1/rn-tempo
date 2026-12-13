import { describe, expect, it } from 'vitest';

import { filterLog, loadLevelFilter, logClock, logSummary, parseLogLine, readLog, saveLevelFilter } from './serverLog';

const AT = Date.parse('2026-12-13T22:41:06.000Z');
const pino = (level: number, msg: string, extra: Record<string, unknown> = {}): string =>
  JSON.stringify({ level, time: AT, pid: 7, hostname: 'box', name: 'tempo', msg, ...extra });

function memory(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => {
      values.clear();
    },
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

describe('server log', () => {
  it('AC-D3-20: reads an engine line as time, level and message, with its other fields as details', () => {
    const line = parseLogLine(pino(50, 'request failed', { err: 'boom', method: 'GET', path: '/v1/cart' }), 3);
    expect(line).toMatchObject({ index: 3, at: AT, level: 'error', message: 'request failed', details: 'err: boom · method: GET · path: /v1/cart' });
    expect(parseLogLine(pino(40, 'handler did not finish'), 0).level).toBe('warn');
    expect(parseLogLine(pino(30, 'definition applied', { ops: ['add'] }), 0)).toMatchObject({ level: 'info', details: 'ops: ["add"]' });
    expect(parseLogLine(pino(20, 'debugging'), 0).level).toBe('info');
    expect(parseLogLine(pino(60, 'stopping'), 0).level).toBe('error');
    expect(logClock(AT)).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });

  it('AC-D3-20: keeps a line that is not JSON as it was printed, and reads the log newest first', () => {
    expect(parseLogLine('Error: port 8556 is taken', 0)).toMatchObject({ at: null, level: 'error', message: 'Error: port 8556 is taken', details: '' });
    expect(parseLogLine('warning: no seed file', 0).level).toBe('warn');
    expect(parseLogLine('listening on 8556', 0).level).toBe('info');
    const lines = readLog([pino(30, 'first'), '', pino(30, 'second')]);
    expect(lines.map((line) => [line.index, line.message])).toEqual([
      [2, 'second'],
      [0, 'first'],
    ]);
    expect(lines[0]?.raw).toBe(pino(30, 'second'));
  });

  it('AC-D3-21: filters by level and by text, and sums up the levels it read', () => {
    const lines = readLog([pino(30, 'listening'), pino(40, 'body is missing "shipping"'), pino(50, 'upstream refused'), pino(40, 'no route', { path: '/v1/recs' })]);
    expect(filterLog(lines, 'warn', '').map((line) => line.message)).toEqual(['no route', 'body is missing "shipping"']);
    expect(filterLog(lines, 'error', '').map((line) => line.message)).toEqual(['upstream refused']);
    expect(filterLog(lines, 'all', 'RECS').map((line) => line.message)).toEqual(['no route']);
    expect(logSummary(lines)).toBe('4 lines · 2 warnings · 1 error');
    expect(logSummary(readLog([pino(30, 'one')]))).toBe('1 line');
  });

  it('AC-D3-22: remembers the level filter per backend', () => {
    const storage = memory();
    expect(loadLevelFilter('/work/shop', storage)).toBe('all');
    saveLevelFilter('/work/shop', 'warn', storage);
    saveLevelFilter('/work/blog', 'error', storage);
    expect(loadLevelFilter('/work/shop', storage)).toBe('warn');
    expect(loadLevelFilter('/work/blog', storage)).toBe('error');
    saveLevelFilter('/work/shop', 'all', storage);
    expect(loadLevelFilter('/work/shop', storage)).toBe('all');
    storage.setItem('mockyard.traffic.logLevel.v1', 'not json');
    expect(loadLevelFilter('/work/blog', storage)).toBe('all');
    expect(loadLevelFilter('/work/blog', null)).toBe('all');
  });
});
