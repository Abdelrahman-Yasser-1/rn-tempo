// The path goes around the alias that leads to this file.
export * from '../../node_modules/react-native-web/dist/index';

const denied = () => Promise.resolve('denied');

/** A browser has no native modules. */
export const TurboModuleRegistry = { get: () => null, getEnforcing: () => ({}) };

/** The browser goes back by itself. */
export const BackHandler = {
  addEventListener: () => ({ remove: () => {} }),
  exitApp: () => {},
};

export const PermissionsAndroid = {
  PERMISSIONS: {},
  RESULTS: { GRANTED: 'granted', DENIED: 'denied', NEVER_ASK_AGAIN: 'never_ask_again' },
  check: () => Promise.resolve(false),
  request: denied,
  requestMultiple: () => Promise.resolve({}),
};
