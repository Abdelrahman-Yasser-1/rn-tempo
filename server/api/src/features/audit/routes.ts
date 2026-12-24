import type { AppDeps } from '../../app.ts';
import { getOverview, listAudit } from '../../contract/admin/reports.ts';
import { PAGE_SIZE } from '../../contract/admin/shared.ts';
import type { AdminMount } from '../../shared/admin-mount.ts';
import { secondsAfter } from '../../shared/clock.ts';
import { readConfig } from '../app-config/config.ts';
import { liveEntries } from '../content/state.ts';
import type { Changes } from './audit.ts';

const WEEK_SECONDS = 7 * 24 * 3600;

export function reportRoutes(
  mount: AdminMount,
  { env, db, clock }: Pick<AppDeps, 'env' | 'db' | 'clock'>,
) {
  const { User, AuditEntry } = db.orm.public;

  mount.read(getOverview, async () => {
    const now = clock();
    const { users } = await User.aggregate((total) => ({ users: total.count() }));
    const { newUsers } = await User.where((row) =>
      row.createdAt.gt(secondsAfter(now, -WEEK_SECONDS)),
    ).aggregate((total) => ({ newUsers: total.count() }));
    const { disabledUsers } = await User.where((row) => row.disabledAt.isNotNull()).aggregate(
      (total) => ({ disabledUsers: total.count() }),
    );
    const { publishedEntries } = await liveEntries(db.orm.public, now).aggregate((total) => ({
      publishedEntries: total.count(),
    }));
    const config = await readConfig(db.orm.public);
    return {
      users,
      newUsers,
      disabledUsers,
      ...(env.CMS_SOURCE === 'builtin' ? { publishedEntries } : {}),
      maintenance: config.maintenance.enabled,
      changedFlags: Object.keys(config.flags).length,
    };
  });

  mount.read(listAudit, async ({ query: { page } }) => {
    const { total } = await AuditEntry.aggregate((all) => ({ total: all.count() }));
    const rows = await AuditEntry.orderBy((row) => row.id.desc())
      .offset((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .all();
    return {
      total,
      pageSize: PAGE_SIZE,
      items: rows.map(({ id, at, adminName, action, target, changes }) => ({
        id,
        at: at.toISOString(),
        admin: adminName,
        action,
        target,
        changes: changes as Changes,
      })),
    };
  });
}
