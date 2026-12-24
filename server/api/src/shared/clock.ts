/** The current time. Tests pass their own, so nothing has to wait. */
export type Clock = () => Date;

export function secondsAfter(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}
