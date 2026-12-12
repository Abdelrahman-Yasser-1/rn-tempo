import { describe, expect, it } from 'vitest';

import {
  environmentNameProblem,
  mergeRows,
  newRow,
  parseDotEnv,
  rowsOf,
  rowsProblem,
  toDotEnv,
  usageOf,
  variablesInput,
  withCopied,
} from './environments';

const staging = {
  name: 'Staging',
  variables: [
    { name: 'baseUrl', value: 'https://staging.example.com' },
    { name: 'token', secret: true, hasValue: true },
  ],
};

describe('environments', () => {
  it('keeps a stored secret unless a new value is typed', () => {
    const rows = rowsOf(staging);
    expect(variablesInput(rows)).toEqual([
      { name: 'baseUrl', value: 'https://staging.example.com' },
      { name: 'token', secret: true },
    ]);
    const typed = rows.map((row) =>
      row.name === 'token' ? { ...row, value: 'abc', typed: true } : row,
    );
    expect(variablesInput(typed)[1]).toEqual({ name: 'token', secret: true, value: 'abc' });
    expect(variablesInput([...rows, newRow()])).toHaveLength(2);
  });

  it('refuses bad and repeated names', () => {
    expect(rowsProblem([newRow('a b')])).toMatch(/letters, digits/);
    expect(rowsProblem([newRow('id'), newRow('id')])).toBe('id is listed twice.');
    expect(rowsProblem([newRow('id'), newRow('')])).toBeNull();
    expect(environmentNameProblem('staging', [staging])).toBe(
      'There is already an environment named staging.',
    );
    expect(environmentNameProblem('a/b', [])).toMatch(/can’t hold/);
    expect(environmentNameProblem('QA', [staging])).toBeNull();
  });

  it('reads a .env block and merges it into the rows', () => {
    const parsed = parseDotEnv(
      [
        '# comment',
        'export baseUrl=http://localhost:4401',
        'locale="ar-EG"',
        "quote='a # b'",
        'plain=value # note',
        'not a line',
        'locale=en',
      ].join('\n'),
    );
    expect(parsed).toEqual({
      variables: [
        { name: 'baseUrl', value: 'http://localhost:4401' },
        { name: 'locale', value: 'en' },
        { name: 'quote', value: 'a # b' },
        { name: 'plain', value: 'value' },
      ],
      skipped: 1,
    });
    const merged = mergeRows(rowsOf(staging), parsed.variables);
    expect(merged.map((row) => `${row.name}=${row.value}`)).toEqual([
      'baseUrl=http://localhost:4401',
      'token=',
      'locale=en',
      'quote=a # b',
      'plain=value',
    ]);
  });

  it('exports a .env block with secrets as their {{name}}', () => {
    expect(
      toDotEnv({
        name: 'QA',
        variables: [...staging.variables, { name: 'greeting', value: 'hi "you"' }],
      }),
    ).toBe('baseUrl=https://staging.example.com\ntoken={{token}}\ngreeting="hi \\"you\\""');
    expect(parseDotEnv('greeting="hi \\"you\\""').variables[0]?.value).toBe('hi "you"');
  });

  it('counts the requests that use each variable', () => {
    const usage = usageOf([
      { method: 'GET', url: '{{baseUrl}}/a', headers: [{ name: 'X', value: '{{token}}' }] },
      { method: 'GET', url: '{{baseUrl}}/b', headers: [] },
    ]);
    expect(Object.fromEntries(usage)).toEqual({ baseUrl: 2, token: 1 });
  });

  it('puts copied values into an environment, keeping its other variables and secrets', () => {
    expect(withCopied(staging, { token: 'tok_9', userId: 'u_1' })).toEqual({
      variables: [
        { name: 'baseUrl', value: 'https://staging.example.com' },
        { name: 'token', secret: true, value: 'tok_9' },
        { name: 'userId', value: 'u_1' },
      ],
      added: 1,
      updated: 1,
    });
    expect(withCopied(staging, {}).variables).toEqual([
      { name: 'baseUrl', value: 'https://staging.example.com' },
      { name: 'token', secret: true },
    ]);
  });
});
