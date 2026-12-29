import type { AppDeps } from '../../app.ts';
import {
  readAppConfig,
  updateAppConfig,
  updateFlags,
  updateThemes,
} from '../../contract/admin/app-config.ts';
import type { AdminMount } from '../../shared/admin-mount.ts';
import { changesOf } from '../audit/audit.ts';
import { changeConfig, readConfig } from './config.ts';

export function appConfigAdminRoutes(mount: AdminMount, { db }: Pick<AppDeps, 'db'>): void {
  mount.read(readAppConfig, () => readConfig(db.orm.public));

  mount.write(updateAppConfig, async ({ body }, tables) => {
    const { before, after } = await changeConfig(tables, body);
    const changes = changesOf(before, after, [
      'minSupportedVersion',
      'latestVersion',
      'maintenance',
      'storeUrls',
    ]);
    return { reply: after, audit: { action: 'config.update', target: 'app-config', changes } };
  });

  mount.write(updateFlags, async ({ body }, tables) => {
    const { before, after } = await changeConfig(tables, body);
    const names = Object.keys({ ...before.flags, ...after.flags });
    const changes = changesOf(before.flags, after.flags, names);
    return { reply: after, audit: { action: 'flags.update', target: 'app-config', changes } };
  });
  mount.write(updateThemes, async ({ body }, tables) => {
    const { before, after } = await changeConfig(tables, body);
    const changes = changesOf(before, after, ['themes']);
    return { reply: after, audit: { action: 'themes.update', target: 'app-config', changes } };
  });
}
