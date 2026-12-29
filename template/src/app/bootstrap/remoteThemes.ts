import { logger } from '@services/logger/logger';
import { readRemoteThemes } from '@services/remote-themes';
import { STORAGE_KEYS } from '@services/storage/keys';
import { storage } from '@services/storage/storage';
import { idOfPalette, paletteOfId, showRemoteThemes, type ThemePersistence } from '@theme/index';

/** Shows the themes that the server sent last, so they are there without a connection too. */
export function applyRemoteThemes(): void {
  for (const problem of showRemoteThemes(readRemoteThemes())) {
    logger.warn('Left out a theme of the server', problem);
  }
}

/** Stores the id of a theme and not its place. */
export const remotePaletteStorage: Partial<ThemePersistence> = {
  loadPalette: () => paletteOfId(storage.getString(STORAGE_KEYS.palette)),
  savePalette: (palette) => {
    storage.setString(STORAGE_KEYS.palette, idOfPalette(palette));
  },
};
