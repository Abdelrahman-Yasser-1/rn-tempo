/** Base languages written right to left when the tag does not specify a script. */
const RTL = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'iw', 'ks', 'ku', 'ps', 'sd', 'syr', 'ug', 'ur', 'yi']);
const RTL_SCRIPTS = new Set(['arab', 'hebr', 'thaa', 'syrc', 'nkoo', 'adlm']);

/** Direction of a locale: an explicit script overrides the base language. */
export function directionOf(locale: string): 'rtl' | 'ltr' {
  const parts = locale.trim().toLowerCase().split(/[-_]/);
  const script = parts.slice(1).find((part) => /^[a-z]{4}$/.test(part));
  return (script === undefined ? RTL.has(parts[0] ?? '') : RTL_SCRIPTS.has(script)) ? 'rtl' : 'ltr';
}

/** Exact tag, then base language, preserving the configured spelling. */
export function matchLocale(tag: string, locales: readonly string[]): string | undefined {
  const lower = tag.toLowerCase();
  return locales.find((locale) => locale.toLowerCase() === lower) ?? locales.find((locale) => locale.toLowerCase() === lower.split('-')[0]);
}

/** Negotiates acceptable languages in descending quality order, ignoring exclusions and invalid qualities. */
export function preferredLocale(header: string, locales: readonly string[]): string | undefined {
  const preferences = header.split(',').map((part) => {
    const [tag = '', ...params] = part.trim().split(';');
    const quality = params.find((param) => param.trim().startsWith('q='));
    return { tag: tag.trim(), q: quality === undefined ? 1 : Number(quality.trim().slice(2)) };
  }).filter(({ q }) => q > 0 && q <= 1).sort((a, b) => b.q - a.q);
  for (const { tag } of preferences) {
    const matched = matchLocale(tag, locales);
    if (matched !== undefined) return matched;
  }
  return undefined;
}
