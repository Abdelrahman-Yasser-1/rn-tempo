export type Change = { field: string; from: unknown; to: unknown };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Settings are saved in groups. Shows the one line of a group that differs, not the whole group. */
export function flatten(changes: Readonly<Record<string, { from?: unknown; to?: unknown }>>) {
  const found: Change[] = [];
  function visit(field: string, from: unknown, to: unknown): void {
    if (isObject(from) && isObject(to)) {
      for (const key of Object.keys({ ...from, ...to })) {
        visit(`${field}.${key}`, from[key], to[key]);
      }
    } else if (JSON.stringify(from) !== JSON.stringify(to)) {
      found.push({ field, from, to });
    }
  }
  for (const [field, { from, to }] of Object.entries(changes)) {
    visit(field, from, to);
  }
  return found;
}
