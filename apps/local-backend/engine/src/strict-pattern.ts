/**
 * The strict rules for a scenario's `matches` pattern. The pattern comes from backend.json and runs against what
 * any caller sends, so a pattern that can backtrack for a long time would hang the server (ReDoS). These rules
 * refuse the shapes that cause it, when the definition loads.
 */

/** The longest pattern a `matches` condition may hold. */
export const MAX_PATTERN_CHARS = 200;
/** The most unbounded repeats (`*`, `+`, `{n,}`) one pattern may hold. */
export const MAX_UNBOUNDED_REPEATS = 2;

interface Frame {
  /** Something inside repeats a variable number of times. */
  repeats: boolean;
  /** Something inside has alternatives (`|`). */
  alternates: boolean;
}

interface Quantifier {
  /** The characters the quantifier takes, the lazy `?` included. */
  length: number;
  /** No upper bound: `*`, `+` or `{n,}`. */
  unbounded: boolean;
  /** The count can vary: anything but `{n}`. */
  variable: boolean;
  /** The atom can occur more than once. */
  repeating: boolean;
}

/** The quantifier at `index`, or `undefined` when there is none. */
function quantifierAt(source: string, index: number): Quantifier | undefined {
  const char = source[index];
  let length: number;
  let unbounded: boolean;
  let variable = true;
  let repeating: boolean;
  if (char === '*' || char === '+') {
    length = 1;
    unbounded = true;
    repeating = true;
  } else if (char === '?') {
    length = 1;
    unbounded = false;
    repeating = false;
  } else if (char === '{') {
    const match = /^\{(\d+)(,(\d*))?\}/.exec(source.slice(index));
    if (match === null) return undefined;
    length = match[0].length;
    const min = Number(match[1]);
    const max = match[2] === undefined ? min : match[3] === '' ? Number.POSITIVE_INFINITY : Number(match[3]);
    unbounded = max === Number.POSITIVE_INFINITY;
    variable = max !== min;
    repeating = max > 1;
  } else {
    return undefined;
  }
  if (source[index + length] === '?') length += 1;
  return { length, unbounded, variable, repeating };
}

/** The index just past the escape that starts at `index` (a backslash). */
function escapeEnd(source: string, index: number): number {
  const next = source[index + 1];
  if ((next === 'p' || next === 'P' || next === 'u') && source[index + 2] === '{') {
    const close = source.indexOf('}', index + 3);
    return close === -1 ? source.length : close + 1;
  }
  return index + 2;
}

/** The index just past the character class that starts at `index` (a `[`). */
function classEnd(source: string, index: number): number {
  let i = index + 1;
  while (i < source.length && source[i] !== ']') i = source[i] === '\\' ? escapeEnd(source, i) : i + 1;
  return i + 1;
}

/**
 * Why a pattern is refused by the strict rules, or `undefined` when it is accepted. The pattern must already
 * compile with the `u` flag.
 */
export function strictPatternProblem(source: string): string | undefined {
  if (source.length > MAX_PATTERN_CHARS) return `"${source}" is too long for a pattern. Use at most ${String(MAX_PATTERN_CHARS)} characters.`;
  const stack: Frame[] = [{ repeats: false, alternates: false }];
  let unbounded = 0;
  let i = 0;
  while (i < source.length) {
    const char = source[i];
    let atomEnd: number;
    let inner: Frame | undefined;
    if (char === '\\') {
      const next = source[i + 1] ?? '';
      if (/[1-9]/.test(next) || (next === 'k' && source[i + 2] === '<')) return `"${source}" uses a back-reference, which patterns here do not allow.`;
      atomEnd = escapeEnd(source, i);
    } else if (char === '[') {
      atomEnd = classEnd(source, i);
    } else if (char === '(') {
      if (/^\(\?<?[=!]/.test(source.slice(i))) return `"${source}" uses a lookahead or a lookbehind, which patterns here do not allow.`;
      stack.push({ repeats: false, alternates: false });
      const named = /^\(\?(?::|<[^>]*>)/.exec(source.slice(i));
      i += named === null ? 1 : named[0].length;
      continue;
    } else if (char === ')') {
      inner = stack.pop();
      atomEnd = i + 1;
    } else if (char === '|') {
      const frame = stack.at(-1);
      if (frame !== undefined) frame.alternates = true;
      i += 1;
      continue;
    } else {
      atomEnd = i + 1;
    }
    const quantifier = quantifierAt(source, atomEnd);
    const frame = stack.at(-1);
    if (inner !== undefined && frame !== undefined) {
      if (quantifier?.repeating === true && (inner.repeats || inner.alternates)) {
        return `"${source}" repeats a group that repeats or has alternatives inside, which can be very slow. Write it without the nested repeat.`;
      }
      frame.repeats ||= inner.repeats;
      frame.alternates ||= inner.alternates;
    }
    if (quantifier !== undefined) {
      if (quantifier.variable && frame !== undefined) frame.repeats = true;
      if (quantifier.unbounded) unbounded += 1;
      if (unbounded > MAX_UNBOUNDED_REPEATS) return `"${source}" has more than ${String(MAX_UNBOUNDED_REPEATS)} unbounded repeats (*, + or {n,}), which can be very slow.`;
      i = atomEnd + quantifier.length;
    } else {
      i = atomEnd;
    }
  }
  return undefined;
}
