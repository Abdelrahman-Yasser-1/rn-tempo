import { AppConfigSchema, type AppConfig } from '../../contract/app-config.ts';
import type { Tables } from '../../shared/database.ts';

/** Until somebody stores a configuration: nobody has to update and no flag changes. */
export const DEFAULT_APP_CONFIG: AppConfig = {
  minSupportedVersion: { ios: '0.0.0', android: '0.0.0' },
  latestVersion: { ios: '0.0.0', android: '0.0.0' },
  maintenance: { enabled: false },
  flags: {},
  storeUrls: { ios: '', android: '' },
};

export async function readConfig(tables: Tables): Promise<AppConfig> {
  const row = await tables.AppConfig.first({ id: 1 });
  return row ? AppConfigSchema.parse(row.data) : DEFAULT_APP_CONFIG;
}

/**
 * Changes one part and keeps the rest. Two people can save at once: the second one waits here and
 * then starts from what the first one saved.
 */
export async function changeConfig(tables: Tables, change: Partial<AppConfig>) {
  // It writes nothing to a row that exists, but locks it until the transaction ends.
  const row = await tables.AppConfig.upsert({
    create: { id: 1, data: DEFAULT_APP_CONFIG },
    update: {},
  });
  const before = AppConfigSchema.parse(row.data);
  const after = { ...before, ...change };
  await tables.AppConfig.where({ id: 1 }).updateAll({ data: after });
  return { before, after };
}
