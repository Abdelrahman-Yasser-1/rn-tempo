const two = (value: number) => String(value).padStart(2, '0');

/** For `<input type="datetime-local">`, which knows no time zone: the time on this computer's clock. */
export function toLocalInput(iso: string | null): string {
  if (iso === null) {
    return '';
  }
  const at = new Date(iso);
  const day = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
  return `${day}T${two(at.getHours())}:${two(at.getMinutes())}`;
}

export const fromLocalInput = (text: string): string | null =>
  text === '' ? null : new Date(text).toISOString();

export const timeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;
