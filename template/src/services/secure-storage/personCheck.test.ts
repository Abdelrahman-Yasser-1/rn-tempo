import * as Keychain from 'react-native-keychain';

import { personCheck } from './personCheck';

const prompt = { title: 'Unlock', cancel: 'Cancel' };

beforeEach(() => {
  jest.clearAllMocks();
});

describe('isAvailable', () => {
  test('AC-1: a code of the phone is enough', async () => {
    jest.mocked(Keychain.getSupportedBiometryType).mockResolvedValueOnce(null);
    await expect(personCheck.isAvailable()).resolves.toBe(true);
  });

  test('AC-1: a fingerprint alone is enough', async () => {
    jest.mocked(Keychain.isPasscodeAuthAvailable).mockResolvedValueOnce(false);
    await expect(personCheck.isAvailable()).resolves.toBe(true);
  });

  test('AC-1: a phone without either cannot use it', async () => {
    jest.mocked(Keychain.isPasscodeAuthAvailable).mockResolvedValueOnce(false);
    jest.mocked(Keychain.getSupportedBiometryType).mockResolvedValueOnce(null);
    await expect(personCheck.isAvailable()).resolves.toBe(false);
  });
});

describe('setUp and check', () => {
  test('AC-1: the entry opens only for a person, and setting it up asks', async () => {
    await expect(personCheck.setUp(prompt)).resolves.toBe('passed');
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith(
      'person-check',
      expect.any(String),
      expect.objectContaining({
        accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_ANY_OR_DEVICE_PASSCODE,
        accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
        authenticationPrompt: prompt,
      }),
    );
    // iPhones save without a question, so only reading proves that the person can open it.
    expect(Keychain.getGenericPassword).toHaveBeenCalledTimes(1);
  });

  test('saves nothing on a phone without a screen lock', async () => {
    jest.mocked(Keychain.isPasscodeAuthAvailable).mockResolvedValue(false);
    jest.mocked(Keychain.getSupportedBiometryType).mockResolvedValue(null);
    await expect(personCheck.setUp(prompt)).resolves.toBe('missing');
    expect(Keychain.setGenericPassword).not.toHaveBeenCalled();
  });

  test('AC-1: a cancelled question leaves nothing behind', async () => {
    jest
      .mocked(Keychain.getGenericPassword)
      .mockRejectedValueOnce(
        Object.assign(new Error('User canceled the operation.'), { code: '-128' }),
      );
    await expect(personCheck.setUp(prompt)).resolves.toBe('cancelled');
    await expect(personCheck.check(prompt)).resolves.toBe('missing');
  });

  test.each([
    Object.assign(new Error('User canceled the operation.'), { code: '-128' }),
    Object.assign(new Error('code: 10, msg: Cancelled'), { code: 'E_CRYPTO_FAILED' }),
    Object.assign(new Error('code: 13, msg: Cancel'), { code: 'E_CRYPTO_FAILED' }),
  ])('AC-2: distinguishes a native cancellation from a failure', async (error) => {
    jest.mocked(Keychain.getGenericPassword).mockRejectedValueOnce(error);
    await expect(personCheck.check(prompt)).resolves.toBe('cancelled');
  });

  test('AC-5: says when the entry is gone', async () => {
    await expect(personCheck.check(prompt)).resolves.toBe('missing');
  });

  test('AC-5: says when the phone has no screen lock any more', async () => {
    await personCheck.setUp(prompt);
    jest.mocked(Keychain.isPasscodeAuthAvailable).mockResolvedValue(false);
    jest.mocked(Keychain.getSupportedBiometryType).mockResolvedValue(null);
    await expect(personCheck.check(prompt)).resolves.toBe('missing');
  });

  test('AC-2: a wrong face is not a pass', async () => {
    await personCheck.setUp(prompt);
    jest.mocked(Keychain.getGenericPassword).mockRejectedValueOnce(new Error('no match'));
    await expect(personCheck.check(prompt)).resolves.toBe('failed');
  });

  test('AC-6: clear deletes the entry', async () => {
    await personCheck.setUp(prompt);
    await personCheck.clear();
    await expect(personCheck.check(prompt)).resolves.toBe('missing');
  });
});
