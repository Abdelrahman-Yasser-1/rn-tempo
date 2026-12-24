import { z } from 'zod';

export const PAGE_SIZE = 20;

export const idParams = z.object({
  id: z.coerce
    .number()
    .int()
    .min(1)
    .max(2 ** 31 - 1),
});

export const pageInput = z.coerce.number().int().min(1).max(100_000).default(1);

/** One page of a list, newest first. */
export const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), total: z.int(), pageSize: z.int() });

export const isoDate = z.iso.datetime();
