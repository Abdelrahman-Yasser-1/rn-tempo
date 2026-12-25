import { and, or } from '@prisma/orm-postgres/orm-client';
import type { z } from 'zod';

import type { AppDeps } from '../../app.ts';
import { DEFAULT_LOCALE, type Locale } from '../../contract/content.ts';
import { textsSchema, topicSchema, type NotificationSchema } from '../../contract/notifications.ts';
import { Problem } from '../../shared/problem.ts';
import type { Users } from '../users/users.ts';

type Deps = Pick<AppDeps, 'db' | 'clock'> & Readonly<{ users: Users }>;
type Person = Awaited<ReturnType<Users['get']>>;
type Page = Readonly<{ limit: number; before?: number | undefined; language: Locale }>;

/** How many are marked as read with one statement. PostgreSQL takes at most 65,535 values in one. */
const BATCH = 1000;

/** What people get to see, and what they did with it. */
export function createNotifications({ db, clock, users }: Deps) {
  const { Notification, NotificationReceipt } = db.orm.public;

  /** Sent to this person, or to everybody since the account exists. Also what was taken back. */
  function addressedTo({ id, createdAt }: Person) {
    return Notification.where((row) =>
      or(row.userId.eq(id), and(row.userId.isNull(), row.createdAt.gte(createdAt))),
    );
  }

  /** The one place that decides what a person sees. The list and the count both start here. */
  function visibleTo(person: Person) {
    return addressedTo(person)
      .where({ takenBackAt: null })
      .where((row) =>
        row.receipts.none((receipt) =>
          and(receipt.userId.eq(person.id), receipt.removedAt.isNotNull()),
        ),
      )
      .with((query) => !person.wantsNews && query.where((row) => row.topic.neq('news')));
  }

  /** Reading or removing one writes a receipt, so unread is what has none. */
  function unreadBy(person: Person) {
    return visibleTo(person).where((row) =>
      row.receipts.none((receipt) => receipt.userId.eq(person.id)),
    );
  }

  /** Two devices can do this at the same time: the database skips what the other one wrote. */
  async function markRead(userId: number, ids: readonly number[]): Promise<void> {
    const readAt = clock();
    await NotificationReceipt.createAndCount(
      ids.map((notificationId) => ({ userId, notificationId, readAt })),
      { onConflict: 'skip' },
    );
  }

  async function list(userId: number, { limit, before, language }: Page) {
    // One more than asked for says whether there is a next page.
    const rows = await visibleTo(await users.get(userId))
      .with((query) => before !== undefined && query.where((row) => row.id.lt(before)))
      .orderBy((row) => row.id.desc())
      .limit(limit + 1)
      .include('receipts', (receipt) => receipt.where({ userId }))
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
          read: row.receipts.length > 0,
          createdAt: row.createdAt.toISOString(),
        };
      }),
      next: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async function countUnread(userId: number): Promise<number> {
    const { unread } = await unreadBy(await users.get(userId)).aggregate((aggregate) => ({
      unread: aggregate.count(),
    }));
    return unread;
  }

  async function read(userId: number, id: number): Promise<void> {
    if (!(await visibleTo(await users.get(userId)).first({ id }))) {
      throw new Problem(404, 'Not found');
    }
    await markRead(userId, [id]);
  }

  async function readAll(userId: number): Promise<void> {
    const person = await users.get(userId);
    let ids: number[];
    do {
      const rows = await unreadBy(person).select('id').limit(BATCH).all();
      ids = rows.map(({ id }) => id);
      if (ids.length > 0) {
        await markRead(userId, ids);
      }
    } while (ids.length === BATCH);
  }

  /** Also takes one that is already gone: a list on a phone can be out of date. */
  async function remove(userId: number, id: number): Promise<void> {
    if (!(await addressedTo(await users.get(userId)).first({ id }))) {
      throw new Problem(404, 'Not found');
    }
    const removedAt = clock();
    await NotificationReceipt.upsert({
      create: { userId, notificationId: id, removedAt },
      update: { removedAt },
    });
  }

  async function settings(userId: number) {
    return { news: (await users.get(userId)).wantsNews };
  }

  async function choose(userId: number, { news }: Readonly<{ news: boolean }>) {
    await db.orm.public.User.where({ id: userId }).updateAll({ wantsNews: news });
    return { news };
  }

  return { list, countUnread, read, readAll, remove, settings, choose };
}

export type Notifications = ReturnType<typeof createNotifications>;
