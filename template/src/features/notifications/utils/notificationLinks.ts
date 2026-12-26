import { Linking } from 'react-native';

import { ENV } from '@config/env';
import { logger } from '@services/logger/logger';

const MAX_LINK_LENGTH = 200;
/** Path segments of letters, digits, `-` and `_`. So no scheme, host, query or `..`. */
const PATH_PATTERN = /^[\w-]+(?:\/[\w-]+)*$/;

/** Whether a path is a screen of this app; the app passes its own check in. */
type PathCheck = (path: string) => boolean;

let isKnownPath: PathCheck | undefined;

/** Sets the check for known paths. Until then no link is opened. */
export function setNotificationPathCheck(check: PathCheck): void {
  isKnownPath = check;
}

/** The path that a notification opens, or `null` when this version of the app has no such screen. */
export function getLinkPath(link: string | null): string | null {
  const path = link?.replace(/^\//, '') ?? '';
  return path.length <= MAX_LINK_LENGTH && PATH_PATTERN.test(path) && isKnownPath?.(path) === true
    ? path
    : null;
}

/** Opens a path of `getLinkPath` the same way as a deep link. */
export async function openLinkPath(path: string): Promise<void> {
  try {
    await Linking.openURL(`${ENV.DEEP_LINK_SCHEME}://${path}`);
  } catch (error) {
    // Not the error itself: its message repeats the url.
    logger.warn(
      'Notifications: could not open a link',
      error instanceof Error ? error.name : typeof error,
    );
  }
}
