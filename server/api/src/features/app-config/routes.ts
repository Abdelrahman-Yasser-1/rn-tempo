import type { AppDeps } from '../../app.ts';
import { AppConfigSchema, getAppConfig, type AppConfig } from '../../contract/app-config.ts';
import type { Mount } from '../../shared/endpoint.ts';

/** Until somebody stores a configuration: nobody has to update and no flag changes. */
export const DEFAULT_APP_CONFIG: AppConfig = {
  minSupportedVersion: { ios: '0.0.0', android: '0.0.0' },
  latestVersion: { ios: '0.0.0', android: '0.0.0' },
  maintenance: { enabled: false },
  flags: {},
  storeUrls: { ios: '', android: '' },
};

export function appConfigRoutes(mount: Mount, { db }: Pick<AppDeps, 'db'>): void {
  mount(getAppConfig, async () => {
    const row = await db.orm.public.AppConfig.first({ id: 1 });
    return row ? AppConfigSchema.parse(row.data) : DEFAULT_APP_CONFIG;
  });
}
