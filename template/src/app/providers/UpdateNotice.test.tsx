import { cleanup, screen, waitFor } from '@testing-library/react-native';
import { http, HttpResponse } from 'msw';
import { act } from 'react'; // @tempo-feature:app-lock
import { Linking } from 'react-native';

import { APP_VERSION } from '@config/constants';
import { ENV } from '@config/env';
import { useAppLockStore } from '@features/app-lock'; // @tempo-feature:app-lock
import { useAuthStore } from '@features/auth';
import type { AppConfig } from '@services/remote-config/appConfig';
import { APP_CONFIG_QUERY_KEY } from '@services/remote-config/remoteConfig';
import { STORAGE_KEYS } from '@services/storage/keys';
import { initStorage, storage } from '@services/storage/storage';
import { createUser } from '@test-utils/factories/user';
import { server } from '@test-utils/msw/server';
import { renderWithProviders } from '@test-utils/renderWithProviders';
import { mockAppConfig } from '@test-utils/seed';

import { UpdateNotice } from './UpdateNotice';

const configUrl = `${ENV.API_BASE_URL}${ENV.APP_CONFIG_PATH}`;
const TITLE = 'New version available';

async function renderNotice(patch: Partial<AppConfig> = {}) {
  server.use(http.get(configUrl, () => HttpResponse.json({ ...mockAppConfig, ...patch })));
  const view = await renderWithProviders(<UpdateNotice />);
  await waitFor(() => {
    expect(view.queryClient.getQueryState(APP_CONFIG_QUERY_KEY)?.status).toBe('success');
  });
  return view;
}

const latest = (version: string) => ({ latestVersion: { ios: version, android: version } });

beforeEach(async () => {
  await initStorage();
  storage.clearAll();
  useAuthStore.setState({ status: 'signedIn', user: createUser(), pendingLink: null });
});

describe('UpdateNotice', () => {
  test('AC-11: tells about a newer version', async () => {
    await renderNotice(latest('99.0.0'));
    expect(await screen.findByText(TITLE)).toBeOnTheScreen();
    expect(screen.getByText('Version 99.0.0 is in the store.')).toBeOnTheScreen();
  });

  test('AC-11: says nothing when this is the newest version', async () => {
    await renderNotice(latest(APP_VERSION));
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
  });

  // @tempo-feature:app-lock:start
  test('AC-11: waits until the app is unlocked', async () => {
    useAppLockStore.setState({ isLocked: true });
    await renderNotice(latest('99.0.0'));
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    act(() => {
      useAppLockStore.getState().open();
    });
    expect(await screen.findByText(TITLE)).toBeOnTheScreen();
  });
  // @tempo-feature:app-lock:end

  test('AC-11: "Later" ends it for this version, and the next one is told again', async () => {
    const { user } = await renderNotice(latest('99.0.0'));
    await user.press(await screen.findByRole('button', { name: 'Later' }));
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    expect(storage.getString(STORAGE_KEYS.updateNoticeVersion)).toBe('99.0.0');
    await cleanup();

    await renderNotice(latest('99.0.0'));
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
    await cleanup();

    await renderNotice(latest('99.1.0'));
    expect(await screen.findByText(TITLE)).toBeOnTheScreen();
  });

  test('AC-11: "Update" opens the store page and ends it for this version', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const { user } = await renderNotice(latest('99.0.0'));
    await user.press(await screen.findByRole('button', { name: 'Update' }));
    await waitFor(() => {
      expect(openURL).toHaveBeenCalledWith(mockAppConfig.storeUrls.ios);
    });
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
  });

  test('AC-11: waits until somebody is signed in', async () => {
    useAuthStore.setState({ status: 'signedOut', user: null, pendingLink: null });
    await renderNotice(latest('99.0.0'));
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
  });

  test('says nothing without a store page to open', async () => {
    await renderNotice({ ...latest('99.0.0'), storeUrls: { ios: '', android: '' } });
    expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
  });
});
