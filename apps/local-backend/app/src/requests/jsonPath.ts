/**
 * A JSONPath filter for the response body (R8): `$.items[*].id`, `$..name`, `$.items[?(@.price < 10)]`. It runs on
 * the body already in the app, so nothing goes back to the engine.
 *
 * What it reads: `$` (may be left out), `.key`, `['key']` or `["key"]`, `[0]` and `[-1]`, `[*]` and `.*`, `..` (every
 * level below), slices `[1:3]` and `[::2]`, lists `[0,2]` or `['a','b']`, and filters `[?(@.key)]` or
 * `[?(@.key op value)]` with `==`, `!=`, `<`, `<=`, `>`, `>=`, joined by `&&` and `||`. `.length` on a list or text
 * counts it, as the checks do.
 */

export type JsonPathResult = { matches: unknown[] } | { error: string };

/** The most matches kept, so a `$..*` over a large body stays quick. */
export const MAX_MATCHES = 10_000;

type Selector =
  | { kind: 'key'; key: string }
  | { kind: 'index'; index: number }
  | { kind: 'all' }
  | { kind: 'slice'; start?: number; end?: number; step?: number }
  | { kind: 'union'; items: (string | number)[] }
  | { kind: 'filter'; test: Test };

type Step = Readonly<{ deep: boolean; selector: Selector }>;

type Literal = string | number | boolean | null;
type Test =
  | { kind: 'exists'; path: Step[] }
  | { kind: 'compare'; path: Step[]; op: Op; value: Literal }
  | { kind: 'and'; left: Test; right: Test }
  | { kind: 'or'; left: Test; right: Test };

const OPS = ['==', '!=', '<=', '>=', '<', '>'] as const;
type Op = (typeof OPS)[number];

class PathError extends Error {}

const NAME = /^[A-Za-z_$][A-Za-z0-9_$-]*/;

/** Reads a quoted string at `text[at]`, returning it and the index after the closing quote. */
function quoted(text: string, at: number): [string, number] {
  const quote = text[at];
  let out = '';
  let index = at + 1;
  while (index < text.length) {
    const char = text[index] ?? '';
    if (char === '\\') {
      out += text[index + 1] ?? '';
      index += 2;
      continue;
    }
    if (char === quote) return [out, index + 1];
    out += char;
    index += 1;
  }
  throw new PathError('a quote is not closed');
}

/** Splits `text` at each top-level `separator`, ignoring any inside quotes or brackets. */
function splitTop(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? '';
    if (char === '"' || char === "'") {
      index = quoted(text, index)[1] - 1;
      continue;
    }
    if (char === '[' || char === '(') depth += 1;
    else if (char === ']' || char === ')') depth -= 1;
    else if (depth === 0 && text.startsWith(separator, index)) {
      parts.push(text.slice(start, index));
      start = index + separator.length;
      index += separator.length - 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

function integer(text: string): number {
  const trimmed = text.trim();
  if (!/^-?\d+$/.test(trimmed)) throw new PathError(`"${trimmed}" is not a whole number`);
  return Number(trimmed);
}

function literal(text: string): Literal {
  const trimmed = text.trim();
  if (trimmed.startsWith('"') || trimmed.startsWith("'")) {
    const [value, end] = quoted(trimmed, 0);
    if (end !== trimmed.length) throw new PathError(`"${trimmed}" has text after its quote`);
    return value;
  }
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null') return null;
  if (trimmed !== '' && Number.isFinite(Number(trimmed))) return Number(trimmed);
  throw new PathError(`"${trimmed}" is not a value; put text in quotes`);
}

function test(text: string): Test {
  const ors = splitTop(text, '||');
  if (ors.length > 1) return ors.map(test).reduce((left, right) => ({ kind: 'or', left, right }));
  const ands = splitTop(text, '&&');
  if (ands.length > 1)
    return ands.map(test).reduce((left, right) => ({ kind: 'and', left, right }));
  let body = text.trim();
  while (body.startsWith('(') && body.endsWith(')')) body = body.slice(1, -1).trim();
  if (body !== text.trim()) return test(body);
  for (const op of OPS) {
    const parts = splitTop(body, op);
    if (parts.length === 2) {
      const [left = '', right = ''] = parts;
      return { kind: 'compare', path: relative(left), op, value: literal(right) };
    }
  }
  return { kind: 'exists', path: relative(body) };
}

/** A path inside a filter, starting at `@` (the item being tested). */
function relative(text: string): Step[] {
  const trimmed = text.trim();
  if (!trimmed.startsWith('@')) throw new PathError(`a filter reads the item as @, as in @.price`);
  return steps(trimmed.slice(1));
}

function bracket(inside: string): Selector {
  const text = inside.trim();
  if (text === '*') return { kind: 'all' };
  if (text.startsWith('?')) {
    let expression = text.slice(1).trim();
    if (expression.startsWith('(') && expression.endsWith(')'))
      expression = expression.slice(1, -1);
    return { kind: 'filter', test: test(expression) };
  }
  const parts = splitTop(text, ',');
  if (parts.length > 1)
    return {
      kind: 'union',
      items: parts.map((part) => {
        const value = part.trim();
        return value.startsWith('"') || value.startsWith("'")
          ? String(literal(value))
          : integer(value);
      }),
    };
  if (text.startsWith('"') || text.startsWith("'"))
    return { kind: 'key', key: String(literal(text)) };
  if (text.includes(':')) {
    const [start = '', end = '', step = '', extra] = text.split(':');
    if (extra !== undefined) throw new PathError(`"${text}" has too many colons`);
    const slice: Selector = { kind: 'slice' };
    if (start.trim() !== '') slice.start = integer(start);
    if (end.trim() !== '') slice.end = integer(end);
    if (step.trim() !== '') {
      slice.step = integer(step);
      if (slice.step === 0) throw new PathError('a slice step cannot be 0');
    }
    return slice;
  }
  return { kind: 'index', index: integer(text) };
}

function steps(text: string): Step[] {
  const out: Step[] = [];
  let index = 0;
  while (index < text.length) {
    let deep = false;
    if (text.startsWith('..', index)) {
      deep = true;
      index += 2;
    } else if (text[index] === '.') index += 1;
    else if (text[index] !== '[') throw new PathError(`expected . or [ at "${text.slice(index)}"`);
    if (text[index] === '[') {
      let depth = 0;
      let end = index;
      for (; end < text.length; end += 1) {
        const char = text[end] ?? '';
        if (char === '"' || char === "'") {
          end = quoted(text, end)[1] - 1;
          continue;
        }
        if (char === '[') depth += 1;
        else if (char === ']') {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      if (end >= text.length) throw new PathError('a [ is not closed');
      out.push({ deep, selector: bracket(text.slice(index + 1, end)) });
      index = end + 1;
      continue;
    }
    if (text[index] === '*') {
      out.push({ deep, selector: { kind: 'all' } });
      index += 1;
      continue;
    }
    const name = NAME.exec(text.slice(index));
    if (name === null) throw new PathError(`expected a key at "${text.slice(index) || 'the end'}"`);
    out.push({ deep, selector: { kind: 'key', key: name[0] } });
    index += name[0].length;
  }
  return out;
}

/** Reads a path into its steps, or throws a PathError saying why it cannot. */
export function parseJsonPath(path: string): Step[] {
  let text = path.trim();
  if (text === '') throw new PathError('it is empty');
  if (text.length > 500) throw new PathError('it is longer than 500 characters');
  if (text.startsWith('$')) text = text.slice(1);
  else if (!text.startsWith('.') && !text.startsWith('[')) text = `.${text}`;
  return steps(text);
}

const children = (value: unknown): unknown[] =>
  Array.isArray(value)
    ? value
    : value !== null && typeof value === 'object'
      ? Object.values(value as Record<string, unknown>)
      : [];

function keyed(value: unknown, key: string | number): unknown[] {
  if (Array.isArray(value)) {
    if (typeof key === 'number') {
      const at = key < 0 ? value.length + key : key;
      return at >= 0 && at < value.length ? [value[at]] : [];
    }
    return key === 'length' ? [value.length] : [];
  }
  if (typeof value === 'string') return key === 'length' ? [value.length] : [];
  if (value !== null && typeof value === 'object' && typeof key === 'string')
    return Object.hasOwn(value, key) ? [(value as Record<string, unknown>)[key]] : [];
  return [];
}

function sliced(value: unknown, selector: Extract<Selector, { kind: 'slice' }>): unknown[] {
  if (!Array.isArray(value)) return [];
  const length = value.length;
  const step = selector.step ?? 1;
  const bound = (at: number | undefined, fallback: number) =>
    at === undefined
      ? fallback
      : at < 0
        ? Math.max(length + at, step > 0 ? 0 : -1)
        : Math.min(at, length);
  const out: unknown[] = [];
  if (step > 0)
    for (let at = bound(selector.start, 0); at < bound(selector.end, length); at += step)
      out.push(value[at]);
  else
    for (let at = bound(selector.start, length - 1); at > bound(selector.end, -1); at += step)
      if (at < length) out.push(value[at]);
  return out;
}

function compare(left: unknown, op: Op, right: Literal): boolean {
  if (op === '==') return left === right;
  if (op === '!=') return left !== right;
  const bothNumbers = typeof left === 'number' && typeof right === 'number';
  const bothText = typeof left === 'string' && typeof right === 'string';
  if (!bothNumbers && !bothText) return false;
  if (op === '<') return left < right;
  if (op === '<=') return left <= right;
  if (op === '>') return left > right;
  return left >= right;
}

function passes(item: unknown, check: Test): boolean {
  if (check.kind === 'and') return passes(item, check.left) && passes(item, check.right);
  if (check.kind === 'or') return passes(item, check.left) || passes(item, check.right);
  const found = run([item], check.path);
  if (check.kind === 'exists') return found.length > 0;
  return found.some((value) => compare(value, check.op, check.value));
}

function select(value: unknown, selector: Selector): unknown[] {
  switch (selector.kind) {
    case 'key':
      return keyed(value, selector.key);
    case 'index':
      return keyed(value, selector.index);
    case 'all':
      return children(value);
    case 'slice':
      return sliced(value, selector);
    case 'union':
      return selector.items.flatMap((item) => keyed(value, item));
    case 'filter':
      return children(value).filter((item) => passes(item, selector.test));
  }
}

/** Every value at or below `value`, the value itself first. */
function descendants(value: unknown, out: unknown[]): void {
  if (out.length > MAX_MATCHES * 4) return;
  out.push(value);
  for (const child of children(value)) descendants(child, out);
}

function run(start: unknown[], path: readonly Step[]): unknown[] {
  let current = start;
  for (const step of path) {
    const from: unknown[] = [];
    if (step.deep) for (const value of current) descendants(value, from);
    else from.push(...current);
    const next: unknown[] = [];
    for (const value of from) {
      for (const found of select(value, step.selector)) {
        next.push(found);
        if (next.length >= MAX_MATCHES) break;
      }
      if (next.length >= MAX_MATCHES) break;
    }
    current = next;
  }
  return current;
}

/** The values `path` picks out of `root`, in order, or why the path cannot be read. */
export function queryJsonPath(root: unknown, path: string): JsonPathResult {
  try {
    return { matches: run([root], parseJsonPath(path)).slice(0, MAX_MATCHES) };
  } catch (error) {
    if (error instanceof PathError) return { error: `Not a path we can read: ${error.message}.` };
    throw error;
  }
}
