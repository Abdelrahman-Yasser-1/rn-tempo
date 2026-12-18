/**
 * One argument for a POSIX shell. A plain word stays as it is; anything else goes in single quotes, where nothing
 * expands (`$(…)`, backticks and `$VAR` stay text), and a single quote becomes `'\''`. Every value a snippet takes from
 * a backend or a person goes through this, so pasting a snippet never runs it.
 */
export function shellQuote(arg: string): string {
  return /^[\w@./:=-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`;
}
