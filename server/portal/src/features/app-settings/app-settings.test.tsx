import { screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { heading, open, startBackend, type Backend } from '../../../test/portal.tsx';
import { send } from '../../../test/send.ts';

let backend: Backend;

beforeAll(async () => {
  backend = await startBackend();
});

afterAll(() => backend.stop());

const settings = {
  minSupportedVersion: { ios: '1.0.0', android: '1.0.0' },
  latestVersion: { ios: '2.0.0', android: '2.0.0' },
  maintenance: { enabled: false },
  storeUrls: { ios: '', android: '' },
};

beforeEach(async () => {
  await backend.enter('admin');
  await send('PUT', '/admin/app-config', settings);
});

const whatPhonesRead = async () =>
  (await backend.api.request.get('/api/v1/app-config')).body as typeof settings;
const minimum = async (platform: 'iOS' | 'Android') =>
  within(
    await screen.findByRole('group', { name: 'Oldest version that still works' }),
  ).getByLabelText(platform);
const line = () => screen.getAllByRole('list').map(({ textContent }) => textContent);

it('draws what happens to each version, while somebody types', async () => {
  const { user } = open('/app-settings');
  const field = await minimum('iOS');
  await user.clear(field);
  expect(screen.getByText('Complete the version to see what happens.')).toBeVisible();
  await user.type(field, '1.4.0');
  await user.click(screen.getByRole('switch', { name: 'Close the app for maintenance' }));
  const text = line()
    .join('\n')
    .replace(/[\u2068\u2069]/g, '');
  expect(text).toContain(
    'Older than 1.4.0Must update first1.4.0 and newerSees the maintenance page',
  );
});

it('asks before it shuts people out, and says whom', async () => {
  const { user } = open('/app-settings');
  const field = await minimum('Android');
  await user.clear(field);
  await user.type(field, '1.5.0');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  const dialog = screen.getByRole('dialog', { name: 'Some people will be shut out' });
  expect(dialog).toHaveTextContent('On Android, versions older than 1.5.0 must update first.');
  expect(dialog).not.toHaveTextContent('iOS');
  expect((await whatPhonesRead()).minSupportedVersion.android).toBe('1.0.0');

  await user.click(within(dialog).getByRole('button', { name: 'Save and shut them out' }));
  expect(await screen.findByText('Saved. Phones get it at their next start.')).toBeVisible();
  expect((await whatPhonesRead()).minSupportedVersion.android).toBe('1.5.0');
  expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
});

it('keeps what somebody else saved in the meantime', async () => {
  const { user } = open('/app-settings');
  await user.type(await screen.findByLabelText('Message on the maintenance page'), 'Back at 10');
  const newest = within(screen.getByRole('group', { name: 'Newest version in the store' }));
  await user.clear(newest.getByLabelText('iOS'));
  await user.type(newest.getByLabelText('iOS'), '2.5.0');
  await send('PUT', '/admin/app-config', {
    ...settings,
    latestVersion: { ios: '2.0.0', android: '3.0.0' },
  });
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await screen.findByText('Saved. Phones get it at their next start.');
  expect(await whatPhonesRead()).toMatchObject({
    latestVersion: { ios: '2.5.0', android: '3.0.0' },
    maintenance: { enabled: false, message: 'Back at 10' },
  });
});

it('shows a refused value at its field, in its own words', async () => {
  const { user } = open('/app-settings');
  const field = await minimum('iOS');
  await user.clear(field);
  await user.type(field, '9.0.0');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await user.click(screen.getByRole('button', { name: 'Save and shut them out' }));
  await waitFor(() => {
    expect(field).toHaveAccessibleDescription(/^Use a version such as 1\.4\.0/);
  });
  expect(field).toBeInvalid();
  expect((await whatPhonesRead()).minSupportedVersion.ios).toBe('1.0.0');
});

it('asks before the page is left with unsaved changes', async () => {
  const { user, path } = open('/app-settings');
  await user.type(await screen.findByLabelText('Message on the maintenance page'), 'Soon');
  await user.click(screen.getByRole('link', { name: 'Users' }));
  await user.click(screen.getByRole('button', { name: 'Stay here' }));
  expect(path()).toBe('/app-settings');
  expect(screen.getByLabelText('Message on the maintenance page')).toHaveValue('Soon');
  await user.click(screen.getByRole('link', { name: 'Users' }));
  await user.click(screen.getByRole('button', { name: 'Leave page' }));
  await heading('Users');
});
