import type { RunnerEnvironment, RunnerRequest, RunnerVariable } from '../api/admin-api.gen';

import { newId, variablesOf } from './model';

/**
 * A variable as the editor holds it (T17.E1). A stored secret comes without its value: `stored` says one is kept, and
 * `typed` says a new value was typed, so an untouched secret is sent without a value and keeps the one it has.
 */
export type EnvRow = Readonly<{
  id: string;
  name: string;
  value: string;
  secret: boolean;
  stored: boolean;
  typed: boolean;
}>;

const VARIABLE_NAME = /^[A-Za-z0-9_.-]{1,100}$/;
/** The names the engine refuses for an environment file. */
const BAD_ENV_NAME = /[\\/:*?"<>|]/;
export const MAX_VARIABLES = 500;

export function rowsOf(environment: RunnerEnvironment): EnvRow[] {
  return environment.variables.map((variable) => ({
    id: newId('v'),
    name: variable.name,
    value: variable.secret === true ? '' : (variable.value ?? ''),
    secret: variable.secret === true,
    stored: variable.secret === true && variable.hasValue === true,
    typed: false,
  }));
}

export const newRow = (name = '', value = ''): EnvRow => ({
  id: newId('v'),
  name,
  value,
  secret: false,
  stored: false,
  typed: value !== '',
});

/** What `PUT /runner/environments/:name` takes. Rows with no name are left out. */
export function variablesInput(rows: readonly EnvRow[]): RunnerVariable[] {
  return rows
    .filter((row) => row.name.trim() !== '')
    .map((row) => {
      const name = row.name.trim();
      if (!row.secret) return { name, value: row.value };
      return row.typed || !row.stored
        ? { name, secret: true, value: row.value }
        : { name, secret: true };
    });
}

/** Why the engine would refuse these rows, or null. */
export function rowsProblem(rows: readonly EnvRow[]): string | null {
  const seen = new Set<string>();
  for (const row of rows) {
    const name = row.name.trim();
    if (name === '') continue;
    if (!VARIABLE_NAME.test(name))
      return `"${name}" can only hold letters, digits, _ . and - (at most 100).`;
    if (seen.has(name)) return `${name} is listed twice.`;
    seen.add(name);
  }
  if (seen.size > MAX_VARIABLES)
    return `An environment has at most ${String(MAX_VARIABLES)} variables.`;
  return null;
}

/** Why a new environment can't have this name, or null. */
export function environmentNameProblem(
  name: string,
  environments: readonly RunnerEnvironment[],
): string | null {
  const trimmed = name.trim();
  if (trimmed === '') return 'Give the environment a name.';
  if (trimmed.length > 120) return 'A name is at most 120 characters.';
  if (trimmed.startsWith('.') || trimmed.endsWith('.'))
    return 'A name can’t start or end with a dot.';
  if (BAD_ENV_NAME.test(trimmed)) return 'A name can’t hold / \\ : * ? " < > or |.';
  if (environments.some((item) => item.name.toLowerCase() === trimmed.toLowerCase()))
    return `There is already an environment named ${trimmed}.`;
  return null;
}

const unquote = (raw: string): string => {
  const value = raw.trim();
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"'))
    return value.slice(1, -1).replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1);
  const comment = value.search(/\s#/);
  return comment === -1 ? value : value.slice(0, comment).trimEnd();
};

/** Reads a `.env` block: `NAME=value` lines, with `export`, quotes and comments allowed. */
export function parseDotEnv(text: string): {
  variables: { name: string; value: string }[];
  skipped: number;
} {
  const variables: { name: string; value: string }[] = [];
  let skipped = 0;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    const match = /^(?:export\s+)?([^=\s]+)\s*=(.*)$/.exec(trimmed);
    const name = match?.[1];
    if (match === null || name === undefined || !VARIABLE_NAME.test(name)) {
      skipped += 1;
      continue;
    }
    const value = unquote(match[2] ?? '');
    const at = variables.findIndex((item) => item.name === name);
    if (at === -1) variables.push({ name, value });
    else variables[at] = { name, value };
  }
  return { variables, skipped };
}

/** Adds pasted variables: a name already listed takes the new value, a new one is added at the end. */
export function mergeRows(
  rows: readonly EnvRow[],
  variables: readonly { name: string; value: string }[],
): EnvRow[] {
  const out = [...rows];
  for (const { name, value } of variables) {
    const at = out.findIndex((row) => row.name.trim() === name);
    const current = out[at];
    if (current === undefined) out.push(newRow(name, value));
    else out[at] = { ...current, value, typed: true };
  }
  return out;
}

/**
 * The environment's variables with values copied by a request's checks put in (T17.E5): a name already there takes the
 * new value (a secret stays a secret), a new name is added at the end, and every other variable is kept as it is.
 */
export function withCopied(
  environment: RunnerEnvironment,
  values: Readonly<Record<string, string>>,
): { variables: RunnerVariable[]; added: number; updated: number } {
  const rows = rowsOf(environment);
  const entries = Object.entries(values).map(([name, value]) => ({ name, value }));
  const updated = entries.filter((entry) => rows.some((row) => row.name === entry.name)).length;
  return {
    variables: variablesInput(mergeRows(rows, entries)),
    added: entries.length - updated,
    updated,
  };
}

const quoteValue = (value: string): string =>
  value === '' || /^[^\s"'#\\]*$/.test(value)
    ? value
    : `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;

/** The environment as a `.env` block. A secret is written as its `{{name}}`, so its value never leaves this machine. */
export function toDotEnv(environment: RunnerEnvironment): string {
  return environment.variables
    .map((variable) =>
      variable.secret === true
        ? `${variable.name}={{${variable.name}}}`
        : `${variable.name}=${quoteValue(variable.value ?? '')}`,
    )
    .join('\n');
}

/** How many of these requests use each variable, by name. */
export function usageOf(requests: readonly RunnerRequest[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const request of requests)
    for (const name of variablesOf(request)) counts.set(name, (counts.get(name) ?? 0) + 1);
  return counts;
}
