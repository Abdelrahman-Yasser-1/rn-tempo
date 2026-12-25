import type { AppDeps } from '../../app.ts';
import { PAGE_SIZE } from '../../contract/admin/shared.ts';
import {
  closeSupportMessage,
  getSupportMessage,
  listSupportMessages,
  reopenSupportMessage,
  type SupportMessage,
} from '../../contract/admin/support.ts';
import { supportTopic } from '../../contract/support.ts';
import type { AdminMount } from '../../shared/admin-mount.ts';
import type { Tables } from '../../shared/database.ts';
import { Problem } from '../../shared/problem.ts';

const messagesOf = (tables: Tables) => tables.SupportMessage.include('user').include('closedBy');

type Row = Awaited<ReturnType<ReturnType<typeof messagesOf>['all']>>[number];

function view(row: Row): SupportMessage {
  const { user, closedBy } = row;
  return {
    id: row.id,
    from: { id: user.id, name: `${user.firstName} ${user.lastName}`, email: user.email },
    topic: supportTopic.parse(row.topic),
    message: row.message,
    createdAt: row.createdAt.toISOString(),
    closedAt: row.closedAt?.toISOString() ?? null,
    closedBy: closedBy?.name ?? null,
  };
}

async function find(tables: Tables, id: number): Promise<SupportMessage> {
  const row = await messagesOf(tables).first({ id });
  if (!row) {
    throw new Problem(404, 'Not found');
  }
  return view(row);
}

export function supportAdminRoutes(
  mount: AdminMount,
  { db, clock }: Pick<AppDeps, 'db' | 'clock'>,
): void {
  mount.read(listSupportMessages, async ({ query: { page, state, topic } }) => {
    const matching = messagesOf(db.orm.public)
      .with((query) => state === 'open' && query.where((row) => row.closedAt.isNull()))
      .with((query) => state === 'done' && query.where((row) => row.closedAt.isNotNull()))
      .with((query) => topic !== undefined && query.where({ topic }));
    const { total } = await matching.aggregate((all) => ({ total: all.count() }));
    const rows = await matching
      .orderBy((row) => row.id.desc())
      .offset((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .all();
    return { total, pageSize: PAGE_SIZE, items: rows.map(view) };
  });

  mount.read(getSupportMessage, ({ params: { id } }) => find(db.orm.public, id));

  // Two admins can press the same button. Only one of them did it, and the log says who.
  mount.write(closeSupportMessage, async ({ params: { id }, admin }, tables) => {
    const closed = await tables.SupportMessage.where({ id, closedAt: null }).updateAndCount({
      closedAt: clock(),
      closedById: admin.id,
    });
    const reply = await find(tables, id);
    if (closed === 0) {
      throw new Problem(409, 'It is already done');
    }
    return { reply, audit: { action: 'support.close', target: `support:${id}` } };
  });

  mount.write(reopenSupportMessage, async ({ params: { id } }, tables) => {
    const opened = await tables.SupportMessage.where({ id })
      .where((row) => row.closedAt.isNotNull())
      .updateAndCount({ closedAt: null, closedById: null });
    const reply = await find(tables, id);
    if (opened === 0) {
      throw new Problem(409, 'It is already open');
    }
    return { reply, audit: { action: 'support.reopen', target: `support:${id}` } };
  });
}
