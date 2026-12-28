import { createContext } from 'react';

// The path goes around the alias that leads to this file.
import { ScrollView as WebScrollView } from '../../node_modules/react-native-web/dist/index';

export * from '../../node_modules/react-native-web/dist/index';

/** On a phone, a list asks this context if it is in a page that scrolls. A browser does not have it. */
export const ScrollView = Object.assign(WebScrollView as object, { Context: createContext(null) });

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
