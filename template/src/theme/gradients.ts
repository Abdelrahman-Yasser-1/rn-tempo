import type { AppTheme } from './tokens';

/**
 * The gradients of the app (ADR-042), for `backgroundImage`. There are three, each with a job. Buttons,
 * pages, cards and text stay plain. Keep a `backgroundColor` under them.
 */

/** A hero: light falls on the corner where the text starts, so the logo stands on the dark side. */
export const heroGradient = ({ colors }: AppTheme, isRtl: boolean): string =>
  `linear-gradient(${isRtl ? '225deg' : '135deg'}, ${colors.heroFrom} 0%, ${colors.heroTo} 78%)`;

/** A soft light behind a picture, on a ground of the color `edge`. */
export const groundLight = (center: string, edge: string): string =>
  `radial-gradient(circle at 50% 42%, ${center} 0%, ${edge} 75%)`;

/** What scrolls behind something that floats fades into the page. `color` is a hex of six digits. */
export const fadeInto = (color: string): string =>
  `linear-gradient(to bottom, ${color}00 0%, ${color} 70%)`;
