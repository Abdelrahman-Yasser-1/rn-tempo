/** A path for "Try it" and the team server's request runner: an ordinary path (and query) on the public API, never an admin or internal route. */
export function publicPathOk(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('#') || path.includes('\\') || path.length > 4096) return false;
  if ([...path].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f)) return false;
  const [route = ''] = path.split('?', 1);
  if (route.split('/').some((segment) => segment === '..' || segment === '.') || /%2e|%2f|%5c|%00/i.test(route)) return false;
  return !route.startsWith('/__admin');
}
