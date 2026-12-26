import { setNotificationPathCheck } from '@features/notifications';
import { isKnownLinkPath } from '@navigation/linking';

/** Bootstrap step: a notification may open the deep link paths of this app and nothing else. */
export function initNotificationLinks(): Promise<void> {
  setNotificationPathCheck(isKnownLinkPath);
  return Promise.resolve();
}
