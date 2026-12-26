import NativeAppPrivacy from './NativeAppPrivacy';

const nothing = () => {
  // There is nothing to stop.
};

/** Hides the app from the app switcher, and tells when the app was really left. */
export const appPrivacy = {
  /** Shows no content in the app switcher from now on, or shows it again. */
  setContentHidden: (isHidden: boolean): void => {
    NativeAppPrivacy?.setContentHidden(isHidden);
  },

  /**
   * Runs when the app goes out of sight. React Native's `AppState` also reports `background` for a
   * permission question on Android, where the person never left.
   */
  onLeave: (listener: () => void): (() => void) => {
    const subscription = NativeAppPrivacy?.onLeave(listener);
    return subscription
      ? () => {
          subscription.remove();
        }
      : nothing;
  },

  /** Runs when the app is back, with the milliseconds away. Changing the date does not change them. */
  onReturn: (listener: (millisecondsAway: number) => void): (() => void) => {
    const subscription = NativeAppPrivacy?.onReturn(listener);
    return subscription
      ? () => {
          subscription.remove();
        }
      : nothing;
  },
};
