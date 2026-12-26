import { getLinkPath } from '@features/notifications';

import { initNotificationLinks } from './initNotificationLinks';

test('AC-3: notifications open the paths of the app and no others', async () => {
  expect(getLinkPath('settings/theme')).toBeNull();
  await initNotificationLinks();
  expect(getLinkPath('settings/theme')).toBe('settings/theme');
  expect(getLinkPath('settings/unknown')).toBeNull();
});
