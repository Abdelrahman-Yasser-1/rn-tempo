import { screen } from '@testing-library/react-native';

import { ListItem } from '@shared/components';
import { renderWithProviders } from '@test-utils/renderWithProviders';

import { SettingsGroup } from './SettingsGroup';

describe('SettingsGroup', () => {
  test('AC-8: names its rows with a heading', async () => {
    await renderWithProviders(
      <SettingsGroup title="Preferences">
        <ListItem title="Language" />
      </SettingsGroup>,
    );
    expect(screen.getByRole('header', { name: 'Preferences' })).toBeOnTheScreen();
    expect(screen.getByText('Language')).toBeOnTheScreen();
  });

  test('has no heading without a title', async () => {
    await renderWithProviders(
      <SettingsGroup>
        <ListItem title="Log out" />
      </SettingsGroup>,
    );
    expect(screen.queryByRole('header')).not.toBeOnTheScreen();
  });
});
