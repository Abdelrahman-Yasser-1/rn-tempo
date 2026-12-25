import type { AppDeps } from '../../app.ts';
import {
  getAudience,
  getSentNotification,
  listSentNotifications,
  sendNotification,
  takeBackNotification,
  type SentNotification,
} from '../../contract/admin/notifications.ts';
import { PAGE_SIZE } from '../../contract/admin/shared.ts';
import { textsSchema, topicSchema, type Topic } from '../../contract/notifications.ts';
import type { AdminMount } from '../../shared/admin-mount.ts';
import type { Tables } from '../../shared/database.ts';
import { Problem } from '../../shared/problem.ts';

type Audience = Readonly<{ topic: Topic; to?: number | null | undefined }>;

/** What the team sent. What the API writes by itself is between the API and that person. */
const sentWith = (tables: Tables) =>
  tables.Notification.where({ automatic: false })
    .include('user')
    .include('admin')
    .include('receipts', (receipt) => receipt.where((row) => row.readAt.isNotNull()).count());

type SentRow = Awaited<ReturnType<ReturnType<typeof sentWith>['all']>>[number];

function view(row: SentRow): SentNotification {
  const { user, admin } = row;
  return {
    id: row.id,
    to: user && { id: user.id, name: `${user.firstName} ${user.lastName}`, email: user.email },
    topic: topicSchema.parse(row.topic),
    texts: textsSchema.parse(row.texts),
    link: row.link,
    sentBy: admin?.name ?? null,
    createdAt: row.createdAt.toISOString(),
    takenBackAt: row.takenBackAt?.toISOString() ?? null,
    readers: row.receipts,
  };
}

async function find(tables: Tables, id: number): Promise<SentNotification> {
  const row = await sentWith(tables).first({ id });
  if (!row) {
    throw new Problem(404, 'Not found');
  }
  return view(row);
}

/** Who gets it: not a disabled account, and nobody who switched this topic off. */
async function countPeople(tables: Tables, { topic, to }: Audience): Promise<number> {
  const { people } = await tables.User.where((row) => row.disabledAt.isNull())
    .with((query) => topic === 'news' && query.where({ wantsNews: true }))
    .with((query) => typeof to === 'number' && query.where({ id: to }))
    .aggregate((all) => ({ people: all.count() }));
  return people;
}

export function notificationAdminRoutes(
  mount: AdminMount,
  { db, clock }: Pick<AppDeps, 'db' | 'clock'>,
): void {
  mount.read(listSentNotifications, async ({ query: { page } }) => {
    const { total } = await db.orm.public.Notification.where({ automatic: false }).aggregate(
      (all) => ({ total: all.count() }),
    );
    const rows = await sentWith(db.orm.public)
      .orderBy((row) => row.id.desc())
      .offset((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .all();
    return { total, pageSize: PAGE_SIZE, items: rows.map(view) };
  });

  // Before the endpoint with `:id`, which would take `audience` for a number.
  mount.read(getAudience, async ({ query }) => ({
    people: await countPeople(db.orm.public, query),
  }));

  mount.read(getSentNotification, ({ params: { id } }) => find(db.orm.public, id));

  mount.write(sendNotification, async ({ body: { to, ...content }, admin }, tables) => {
    // The lock keeps the account until the notification is saved.
    if (to !== null && !(await tables.User.where({ id: to }).forKeyShare().first())) {
      throw new Problem(422, 'There is no such person', {
        errors: [{ path: 'to', message: 'does not exist' }],
      });
    }
    const { id } = await tables.Notification.create({ ...content, userId: to, adminId: admin.id });
    return {
      reply: await find(tables, id),
      audit: {
        action: 'notification.send',
        target: `notification:${id}`,
        changes: {
          to: { from: null, to: to === null ? 'everybody' : `user:${to}` },
          topic: { from: null, to: content.topic },
        },
      },
    };
  });

  mount.write(takeBackNotification, async ({ params: { id } }, tables) => {
    // Two admins can do this at the same time. Only one of them did it.
    const taken = await tables.Notification.where({
      id,
      automatic: false,
      takenBackAt: null,
    }).updateAndCount({ takenBackAt: clock() });
    const reply = await find(tables, id);
    if (taken === 0) {
      throw new Problem(409, 'It was already taken back');
    }
    return { reply, audit: { action: 'notification.take-back', target: `notification:${id}` } };
  });
}
