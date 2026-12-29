import type { AppTheme } from './tokens';

/** Height of a field, and of the main button below it. */
export const FIELD_HEIGHT = 56;

/**
 * The frame of everything that takes a value: text fields, pickers, the boxes of a code. A thin line
 * while it waits, a ring of twice that while it is in use. The padding makes up for the difference,
 * so the text does not move.
 */
export const fieldFrame = ({ colors, shapes, spacing }: AppTheme) => {
  const ring = (borderColor: string) => ({
    borderWidth: 2,
    borderColor,
    paddingHorizontal: spacing.gutter - 2,
  });

  return {
    idle: {
      minHeight: FIELD_HEIGHT,
      borderWidth: 1,
      borderRadius: shapes.field,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      paddingHorizontal: spacing.gutter - 1,
    },
    inUse: ring(colors.focus),
    invalid: ring(colors.error),
    /** Read-only or switched off: flat, without a line. */
    inert: { borderColor: 'transparent', backgroundColor: colors.surfaceVariant },
  } as const;
};

/** What stands between a label, its field and the message below. */
export const fieldGap = ({ spacing }: AppTheme): number => spacing.xs + spacing.xxs;
