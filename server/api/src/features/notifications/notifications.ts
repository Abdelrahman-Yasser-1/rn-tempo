import { and, or } from '@prisma/orm-postgres/orm-client';
import type { z } from 'zod';

import type { AppDeps } from '../../app.ts';
import { DEFAULT_LOCALE, type Locale } from '../../contract/content.ts';
import { textsSchema, topicSchema, type NotificationSchema } from '../../contract/notifications.ts';
import type { Users } from '../users/users.ts';

type Deps = Pick<AppDeps, 'db'> & Readonly<{ users: Users }>;
type Person = Awaited<ReturnType<Users['get']>>;
type Page = Readonly<{ limit: number; before?: number | undefined; language: Locale }>;

/** What people get to see, and what they did with it. */
export function createNotifications({ db, users }: Deps) {
  const { Notification } = db.orm.public;

  /** Sent to this person, or to everybody since the account exists. */
  function addressedTo({ id, createdAt }: Person) {
    return Notification.where({ takenBackAt: null }).where((row) =>
      or(row.userId.eq(id), and(row.userId.isNull(), row.createdAt.gte(createdAt))),
    );
  }

  /** The one place that decides what a person sees. The list and the count both start here. */
  function visibleTo(person: Person) {
    return addressedTo(person);
  }

  async function list(userId: number, { limit, before, language }: Page) {
    // One more than asked for says whether there is a next page.
    const rows = await visibleTo(await users.get(userId))
      .with((query) => before !== undefined && query.where((row) => row.id.lt(before)))
      .orderBy((row) => row.id.desc())
      .limit(limit + 1)
      .all();
    const page = rows.slice(0, limit);
    return {
      notifications: page.map((row): z.input<typeof NotificationSchema> => {
        const texts = textsSchema.parse(row.texts);
        const { title = '', body = '' } = texts[language] ?? texts[DEFAULT_LOCALE] ?? {};
        return {
          id: row.id,
          title,
          body,
          link: row.link,
          topic: topicSchema.parse(row.topic),
          read: false,
          createdAt: row.createdAt.toISOString(),
        };
      }),
      next: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
    };
  }

  return { list };
}

export type Notifications = ReturnType<typeof createNotifications>;
