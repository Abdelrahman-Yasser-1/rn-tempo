import { describe, expect, it } from 'vitest';

import type { RunnerResponse } from '../api/admin-api.gen';

import { checkProblem, checksInput, describeCheck, extractProblem, readyChecks } from './checks';

describe('checks', () => {
  it('describes a check in words', () => {
    expect(describeCheck({ source: 'status', op: 'equals', value: '200' })).toBe(
      'Status equals 200',
    );
    expect(describeCheck({ source: 'json', path: 'data.token', op: 'exists' })).toBe(
      'JSON value data.token exists',
    );
    expect(describeCheck({ source: 'time', op: 'lessThan', value: '500' })).toBe(
      'Time (ms) is less than 500',
    );
  });

  it('says what an unfinished check or variable needs', () => {
    expect(checkProblem({ source: 'header', op: 'exists' })).toBe('Name the header.');
    expect(checkProblem({ source: 'json', path: 'a', op: 'equals', value: '' })).toBe(
      'Give a value to compare with.',
    );
    expect(checkProblem({ source: 'time', op: 'lessThan', value: 'fast' })).toBe(
      'This compares numbers, so give a number.',
    );
    expect(checkProblem({ source: 'body', op: 'notExists' })).toBeNull();
    const second = { variable: 'id', source: 'json' as const, path: 'b' };
    const twice = [{ variable: 'id', source: 'json' as const, path: 'a' }, second];
    expect(extractProblem(second, twice)).toBe('id is set twice.');
    expect(extractProblem({ variable: 'a b', source: 'json', path: 'a' }, [])).toMatch(/Name the/);
  });

  it('keeps only finished rows, without a stray path or value', () => {
    const ready = readyChecks(
      [
        { source: 'status', path: 'left over', op: 'exists', value: 'x' },
        { source: 'json', path: '', op: 'equals', value: '1' },
      ],
      [{ variable: 'token', source: 'header', path: ' Authorization ' }],
    );
    expect(ready).toEqual({
      checks: [{ source: 'status', op: 'exists' }],
      extract: [{ variable: 'token', source: 'header', path: 'Authorization' }],
      unfinished: 1,
    });
  });

  it('builds the request for the checks from a response', () => {
    const response = {
      status: 201,
      headers: [{ name: 'content-type', value: 'application/json' }],
      encoding: 'utf8',
      body: '{}',
      timing: { totalMs: 12 },
    } as unknown as RunnerResponse;
    expect(checksInput(response, [{ source: 'status', op: 'equals', value: '201' }], [])).toEqual({
      response: {
        status: 201,
        headers: [{ name: 'content-type', value: 'application/json' }],
        encoding: 'utf8',
        body: '{}',
        timing: { totalMs: 12 },
      },
      checks: [{ source: 'status', op: 'equals', value: '201' }],
      extract: [],
    });
  });
});
