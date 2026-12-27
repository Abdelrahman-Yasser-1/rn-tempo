import { createContext, use } from 'react';
import { I18nManager } from 'react-native';

/**
 * The direction of a part of the screen that differs from the app, such as an Arabic example in the
 * component preview. Without it, the direction of the app counts.
 */
export const RtlContext = createContext<boolean | undefined>(undefined);

/**
 * Whether the layout direction is right-to-left. The direction of the app only changes after a
 * restart, so a plain read is correct; no subscription is needed.
 */
export function useRtl(): boolean {
  return use(RtlContext) ?? I18nManager.isRTL;
}
