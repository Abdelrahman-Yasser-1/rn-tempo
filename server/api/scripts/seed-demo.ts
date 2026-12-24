import { readFile } from 'node:fs/promises';

import { z } from 'zod';

import { createEntry, lockEntry, publish } from '../src/features/content/entries.ts';
import { checkValues, valuesSchema } from '../src/features/content/fields.ts';
import { findFields } from '../src/features/content/types.ts';
import { hashPassword } from '../src/shared/secrets.ts';
import type { Database } from '../src/shared/database.ts';
import type { Env } from '../src/shared/env.ts';

const CATEGORIES = ['beauty', 'fragrances', 'furniture', 'groceries', 'lighting'];
const PRODUCTS = 100;

const contentSchema = z.array(
  z.object({ type: z.string(), slug: z.string(), values: valuesSchema }),
);

type Entry = z.infer<typeof contentSchema>[number];

/** The same steps as in the portal, so that a demo entry is like any other. */
function addPublished(db: Database, { type, slug, values }: Entry): Promise<void> {
  return db.transaction(async (tx) => {
    const tables = tx.orm.public;
    const now = new Date();
    const fields = (await findFields(tables, type)) ?? [];
    const checked = checkValues(fields, values);
    const { id } = await createEntry(tables, {
      type,
      slug,
      values: checked,
      by: 'Demo data',
      at: now,
    });
    const times = { publishAt: null, expireAt: null, now };
    await publish(tables, await lockEntry(tables, id), { fields, values: checked }, times);
  });
}

/** The same user, products and announcements as the app's Mockrain backend. Safe to run again. */
export async function seedDemo(db: Database, appEnv: Env['APP_ENV']): Promise<void> {
  if (appEnv === 'prod') {
    throw new Error('Demo data is not for prod: everyone knows the password of its user.');
  }
  const { User, Product, ContentEntry } = db.orm.public;

  if (!(await User.first({ username: 'emilys' }))) {
    await User.create({
      username: 'emilys',
      email: 'emily.johnson@example.com',
      passwordHash: await hashPassword('emilyspass'),
      firstName: 'Emily',
      lastName: 'Johnson',
      gender: 'female',
      image: 'https://dummyjson.com/icon/emilys/128',
      emailVerifiedAt: new Date(),
    });
  }

  if (!(await Product.first())) {
    const rows = Array.from({ length: PRODUCTS }, (_, index) => ({
      title: `Product ${index + 1}`,
      description: `Description of product ${index + 1}`,
      price: 6 + index,
      category: CATEGORIES[index % CATEGORIES.length] ?? 'other',
      thumbnail: `https://dummyjson.com/image/200x200?text=Product%20${index + 1}`,
      rating: 3 + (index % 20) / 10,
      stock: 11 + index,
    }));
    await Product.createAll(rows);
  }

  const file = new URL('../seed/content.json', import.meta.url);
  for (const entry of contentSchema.parse(JSON.parse(await readFile(file, 'utf8')))) {
    if (!(await ContentEntry.first({ type: entry.type, slug: entry.slug }))) {
      await addPublished(db, entry);
    }
  }
}
