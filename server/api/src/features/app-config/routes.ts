import type { AppDeps } from '../../app.ts';
import { getAppConfig } from '../../contract/app-config.ts';
import type { Mount } from '../../shared/endpoint.ts';
import { readConfig } from './config.ts';

export function appConfigRoutes(mount: Mount, { db }: Pick<AppDeps, 'db'>): void {
  mount(getAppConfig, () => readConfig(db.orm.public));
}
