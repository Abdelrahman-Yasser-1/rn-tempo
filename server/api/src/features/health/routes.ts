import type { AppDeps } from '../../app.ts';
import { getHealth } from '../../contract/health.ts';
import type { Mount } from '../../shared/endpoint.ts';

export function healthRoutes(mount: Mount, { db }: Pick<AppDeps, 'db'>): void {
  mount(getHealth, async () => {
    await db.orm.public.AppConfig.first({ id: 1 });
    return { status: 'ok' as const };
  });
}
