/** A JSON response as the Tree view draws it (R8): one line per value, with its depth, path and type. */

export type JsonKind = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';

export type TreeLine = Readonly<{
  /** The path a check takes (`order.items[0].sku`); `$` for the whole body. */
  path: string;
  depth: number;
  /** The key or index that leads here; absent for the root. */
  label?: string;
  kind: JsonKind;
  /** For a string, number, boolean or null: the value as JSON. For an object or array: how many children. */
  value: string;
  children: number;
}>;

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

export const kindOf = (value: unknown): JsonKind =>
  value === null
    ? 'null'
    : Array.isArray(value)
      ? 'array'
      : typeof value === 'object'
        ? 'object'
        : typeof value === 'number'
          ? 'number'
          : typeof value === 'boolean'
            ? 'boolean'
            : 'string';

/** The path of a child, in the form the engine's checks read (`a.b`, `a[0]`, `a["first name"]`). */
export function childPath(parent: string, key: string | number): string {
  if (typeof key === 'number') return `${parent === '$' ? '' : parent}[${String(key)}]`;
  const part = IDENTIFIER.test(key)
    ? key
    : `["${key.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`;
  if (parent === '$') return part.startsWith('[') ? `$${part}` : part;
  return part.startsWith('[') ? `${parent}${part}` : `${parent}.${part}`;
}

/** The body as JSON, or undefined when it is not JSON. */
export function parseJson(text: string): { value: unknown } | undefined {
  try {
    return { value: JSON.parse(text) as unknown };
  } catch {
    return undefined;
  }
}

/**
 * The lines of the tree, skipping the children of any path in `closed`. Stops after `limit` lines, so a very large
 * body stays quick to draw.
 */
export function treeLines(root: unknown, closed: ReadonlySet<string>, limit = 5000): TreeLine[] {
  const out: TreeLine[] = [];
  const walk = (value: unknown, path: string, depth: number, label?: string) => {
    if (out.length >= limit) return;
    const kind = kindOf(value);
    const entries: [string | number, unknown][] =
      kind === 'array'
        ? (value as unknown[]).map((item, index) => [index, item])
        : kind === 'object'
          ? Object.entries(value as Record<string, unknown>)
          : [];
    out.push({
      path,
      depth,
      ...(label === undefined ? {} : { label }),
      kind,
      value: kind === 'object' || kind === 'array' ? '' : JSON.stringify(value),
      children: entries.length,
    });
    if (closed.has(path)) return;
    for (const [key, child] of entries) walk(child, childPath(path, key), depth + 1, String(key));
  };
  walk(root, '$', 0);
  return out;
}

/** Where `query` appears in `text`, any case, as start offsets. */
export function matchesOf(text: string, query: string): number[] {
  if (query === '') return [];
  const lower = text.toLowerCase();
  const needle = query.toLowerCase();
  const out: number[] = [];
  for (
    let at = lower.indexOf(needle);
    at >= 0 && out.length < 1000;
    at = lower.indexOf(needle, at + needle.length)
  )
    out.push(at);
  return out;
}

/** What the Preview view can draw for a response. */
export function previewKind(
  contentType: string,
  encoding: 'utf8' | 'base64',
): 'html' | 'image' | 'svg' | null {
  if (contentType === 'image/svg+xml') return 'svg';
  if (contentType.startsWith('image/') && encoding === 'base64') return 'image';
  if (contentType === 'text/html' && encoding === 'utf8') return 'html';
  return null;
}
