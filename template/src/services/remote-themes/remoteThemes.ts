import { z } from 'zod';

import { logger } from '@services/logger/logger';
import { STORAGE_KEYS } from '@services/storage/keys';
import { storage } from '@services/storage/storage';

import { parseThemes, type RemoteTheme } from './parseThemes';

/**
 * Keeps what the server sent, for `initTheme`. Never throws, because the version gate comes with the
 * same answer.
 */
export function keepRemoteThemes(value: unknown): void {
  try {
    const themes = parseThemes(value);
    if (themes.length === 0) {
      storage.remove(STORAGE_KEYS.themes);
    } else {
      storage.setJSON(STORAGE_KEYS.themes, themes);
    }
  } catch (error) {
    logger.warn('Could not keep the themes of the server', error);
  }
}

/** The kept themes. Checked again, because an older version of the app may have written them. */
export function readRemoteThemes(): RemoteTheme[] {
  return parseThemes(storage.getJSON(STORAGE_KEYS.themes, z.unknown()));
}
