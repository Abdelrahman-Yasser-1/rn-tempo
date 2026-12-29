import type { ComponentType } from 'react';

import { LINK_PATHS } from './linking';

/** Opened from the Home tab. */
export function createHomeScreens(placeholder: ComponentType) {
  return {
    screens: {
      ItemsList: { screen: placeholder, linking: LINK_PATHS.ItemsList },
    },
  };
}

/** Opened from the Settings tab. */
export function createSettingsScreens(placeholder: ComponentType) {
  return {
    screens: {
      Theme: { screen: placeholder, linking: LINK_PATHS.Theme },
    },
  };
}
