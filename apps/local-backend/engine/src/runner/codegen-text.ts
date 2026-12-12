import type { RunnerHeader } from './request.ts';

/** String literals and header maps shared by the Code sheet's writers (`codegen.ts`, `codegen-live.ts`). */

const controlEscape = (char: string, style: 'u4' | 'swift'): string => {
  const code = char.charCodeAt(0);
  return style === 'swift' ? `\\u{${code.toString(16)}}` : `\\u${code.toString(16).padStart(4, '0')}`;
};

/** A double-quoted string literal that JavaScript, Python and JSON all read the same way. */
export const js = (text: string): string => JSON.stringify(text);

/** A Swift string literal: `\(` would start an interpolation, so every backslash is escaped. */
export const swift = (text: string): string =>
  `"${text.replace(/[\\"\n\r\t]|[\u0000-\u001f\u007f]/g, (char) => ({ '\\': '\\\\', '"': '\\"', '\n': '\\n', '\r': '\\r', '\t': '\\t' })[char] ?? controlEscape(char, 'swift'))}"`;

/** A Kotlin string literal: `$` would start a template. */
export const kotlin = (text: string): string =>
  `"${text.replace(/[\\"$\n\r\t]|[\u0000-\u001f\u007f]/g, (char) => ({ '\\': '\\\\', '"': '\\"', $: '\\$', '\n': '\\n', '\r': '\\r', '\t': '\\t' })[char] ?? controlEscape(char, 'u4'))}"`;

/** A Dart string literal in single quotes: `$` would start an interpolation. */
export const dart = (text: string): string =>
  `'${text.replace(/[\\'$\n\r\t]|[\u0000-\u001f\u007f]/g, (char) => ({ '\\': '\\\\', "'": "\\'", $: '\\$', '\n': '\\n', '\r': '\\r', '\t': '\\t' })[char] ?? controlEscape(char, 'u4'))}'`;

export const indent = (text: string, spaces: number): string => text.replace(/\n/g, `\n${' '.repeat(spaces)}`);

/**
 * Headers for languages that keep them in a map: repeated names are joined (`, `, or `; ` for Cookie), as HTTP allows.
 * `skip` leaves out headers the library sets itself (a multipart Content-Type with its boundary).
 */
export function headerMap(headers: readonly RunnerHeader[], skip: (name: string) => boolean = () => false): [string, string][] {
  const merged = new Map<string, { name: string; values: string[] }>();
  for (const header of headers) {
    if (skip(header.name)) continue;
    const key = header.name.toLowerCase();
    const entry = merged.get(key) ?? { name: header.name, values: [] };
    entry.values.push(header.value);
    merged.set(key, entry);
  }
  return [...merged.values()].map((entry) => [entry.name, entry.values.join(entry.name.toLowerCase() === 'cookie' ? '; ' : ', ')]);
}
