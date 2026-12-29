import { Linking } from 'react-native';

import { ENV } from '@config/env';
import { toast } from '@services/toast/toast';

import { getLinkPath, openLinkPath, setNotificationPathCheck } from './notificationLinks';

afterEach(() => {
  setNotificationPathCheck(() => false);
  jest.restoreAllMocks();
});

describe('links of notifications', () => {
  test('AC-3: a path that the app knows is accepted, with or without a slash at the start', () => {
    setNotificationPathCheck((path) => path === 'settings/theme');
    expect(getLinkPath('settings/theme')).toBe('settings/theme');
    expect(getLinkPath('/settings/theme')).toBe('settings/theme');
    expect(getLinkPath('settings/other')).toBeNull();
    expect(getLinkPath(null)).toBeNull();
  });

  test.each(['https://example.com', '//example.com', 'a/../b', 'items/5?x=1', '', 'a'.repeat(201)])(
    'AC-3: "%s" is never opened, whatever the check says',
    (link) => {
      setNotificationPathCheck((path) => path !== 'example.com');
      expect(getLinkPath(link)).toBeNull();
    },
  );

  test('AC-4: opens through the deep links of the app, and a failure does not throw', async () => {
    const show = jest.spyOn(toast, 'show').mockImplementation(jest.fn());
    const openURL = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no'));
    await openLinkPath('profile');
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
    expect(openURL).toHaveBeenCalledWith(`${ENV.DEEP_LINK_SCHEME}://profile`);
  });
});
