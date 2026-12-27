/**
 * Every duration and spring of the app (AC-M-1). The rules for motion are in `ai/rules/styling.md`,
 * the reasons in the docs, "Motion".
 */

/** Durations in milliseconds. */
export const MOTION_MS = {
  /** The answer to a finger: it must feel immediate. */
  press: 100,
  /** A ripple on Android, from the finger to the corners. */
  ripple: 300,
  /** One swing of a shake. */
  swing: 50,
  /** Everything else: a section, a selection, content that takes the place of its placeholder. */
  base: 200,
} as const;

/** For what may overshoot a little: a tick, a counter. */
export const POP_SPRING = { damping: 12, stiffness: 260, mass: 0.6 } as const;

/** How far things move, in points, and how small a pop starts. */
export const MOTION_OFFSET = { entrance: 16, section: 8, shake: 6 } as const;
export const POP_SCALE = 0.7;
