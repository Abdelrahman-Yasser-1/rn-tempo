import { Linking } from 'react-native';

import { APP_VERSION } from '@config/constants';
import { ENV } from '@config/env';
import { renderHookWithProviders } from '@test-utils/renderWithProviders';

import { useSupportMail } from './useSupportMail';

test('AC-7: shows the address and writes a mail that names the version', async () => {
  jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const { result } = await renderHookWithProviders(() => useSupportMail());

  expect(result.current).toMatchObject({
    subtitle: ENV.SUPPORT_EMAIL,
    accessibilityRole: 'link',
  });
  result.current.onPress();
  await Promise.resolve();

  const url = decodeURIComponent(openURL.mock.calls[0]?.[0] ?? '');
  expect(url).toContain(`mailto:${ENV.SUPPORT_EMAIL}?subject=`);
  expect(url).toContain(APP_VERSION);
});
