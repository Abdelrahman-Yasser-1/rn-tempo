import { describe, expect, it } from 'vitest';

import type { RunnerRunReport, RunnerRunResult } from '../api/admin-api.gen';

import { checksText, mergeRerun, reportFileName, runCommand, shellWord } from './runs';

const listed: RunnerRunResult = {
  path: 'Shop/Orders/List',
  name: 'List',
  passed: true,
  status: 200,
  totalMs: 20,
};

const report: RunnerRunReport = {
  collection: 'Shop/Orders',
  environment: 'Staging',
  startedAt: '2026-12-12T10:00:00.000Z',
  totalMs: 50,
  total: 2,
  passed: 1,
  failed: 1,
  results: [
    listed,
    {
      path: 'Shop/Orders/Pay',
      name: 'Pay',
      passed: false,
      status: 402,
      totalMs: 30,
      error: 'Answered 402.',
    },
  ],
};

describe('run report', () => {
  it('writes the run as a CLI command, quoting what a shell would read', () => {
    expect(runCommand('/work/shop', report)).toBe(
      'mockyard run /work/shop Shop/Orders --env Staging --junit report.xml',
    );
    expect(runCommand("/work/my shop's", { ...report, environment: 'Local' })).toBe(
      "mockyard run '/work/my shop'\\''s' Shop/Orders --junit report.xml",
    );
    expect(shellWord('a b')).toBe("'a b'");
  });

  it('counts checks and names the file', () => {
    expect(checksText(listed)).toBe('no checks');
    expect(
      checksText({
        ...listed,
        checks: [
          { check: { source: 'status', op: 'equals', value: '200' }, passed: true },
          { check: { source: 'time', op: 'lessThan', value: '10' }, passed: false },
        ],
      }),
    ).toBe('1 of 2');
    expect(reportFileName(report)).toBe('Shop-Orders-run');
  });

  it('puts re-run results in place of the old ones', () => {
    const merged = mergeRerun(report, {
      ...report,
      startedAt: '2026-12-12T10:05:00.000Z',
      total: 1,
      passed: 1,
      failed: 0,
      results: [{ path: 'Shop/Orders/Pay', name: 'Pay', passed: true, status: 201, totalMs: 25 }],
    });
    expect(merged).toMatchObject({
      total: 2,
      passed: 2,
      failed: 0,
      totalMs: 45,
      startedAt: '2026-12-12T10:05:00.000Z',
    });
    expect(merged.results.map((result) => result.status)).toEqual([200, 201]);
  });
});
