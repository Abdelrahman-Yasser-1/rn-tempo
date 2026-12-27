import { Platform } from 'react-native';

import { inputAlignment } from './inputAlignment';

describe('inputAlignment', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(['ios', 'android'] as const)(
    'AC-14: starts at the right on %s in a right-to-left language',
    (platform) => {
      jest.replaceProperty(Platform, 'OS', platform);

      expect(inputAlignment(true)).toEqual({ textAlign: 'right' });
      expect(inputAlignment(false)).toEqual({});
    },
  );
});
