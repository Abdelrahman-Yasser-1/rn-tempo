/** Shared prefix, substring, then ordered-character matching; negative means no match. */
export function matchScore(title: string, extra: string, query: string): number {
  const needle = query.trim().toLocaleLowerCase();
  const text = title.toLocaleLowerCase();
  if (!needle) return 0;
  if (text.startsWith(needle)) return 1000 - text.length;
  if (text.includes(needle)) return 500 - text.indexOf(needle);
  const haystack = `${text} ${extra.toLocaleLowerCase()}`;
  let cursor = 0;
  let gaps = 0;
  for (const character of needle) {
    const found = haystack.indexOf(character, cursor);
    if (found < 0) return -1;
    gaps += found - cursor;
    cursor = found + 1;
  }
  return 100 - gaps;
}
