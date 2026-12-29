import { readFile } from 'node:fs/promises';

import { z } from 'zod';

import { createEntry, lockEntry, publish } from '../src/features/content/entries.ts';
import { checkValues, valuesSchema } from '../src/features/content/fields.ts';
import { findFields } from '../src/features/content/types.ts';
import { hashPassword } from '../src/shared/secrets.ts';
import type { Database } from '../src/shared/database.ts';
import type { Env } from '../src/shared/env.ts';

const contentSchema = z.array(
  z.object({ type: z.string(), slug: z.string(), values: valuesSchema }),
);

const productsSchema = z.array(
  z.object({
    title: z.string(),
    description: z.string(),
    price: z.number(),
    category: z.string(),
    thumbnail: z.string(),
    rating: z.number(),
    stock: z.number(),
  }),
);

type Entry = z.infer<typeof contentSchema>[number];

async function readSeed(name: string): Promise<unknown> {
  return JSON.parse(await readFile(new URL(`../seed/${name}`, import.meta.url), 'utf8'));
}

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
    const rows = productsSchema.parse(await readSeed('products.json'));
    await Product.createAll(rows);
  }

  for (const entry of contentSchema.parse(await readSeed('content.json'))) {
    if (!(await ContentEntry.first({ type: entry.type, slug: entry.slug }))) {
      await addPublished(db, entry);
    }
  }
}
