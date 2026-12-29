import * as Keychain from 'react-native-keychain';

import { logger } from '@services/logger/logger';
import { KEYCHAIN_SERVICES } from '@services/storage/keys';

/** Texts of the question that the phone asks, already translated. */
export type PersonCheckPrompt = { title: string; cancel: string };

/** `missing`: there is nothing to check with, because the phone has no screen lock or the entry is gone. */
export type PersonCheckResult = 'passed' | 'cancelled' | 'failed' | 'missing';

// The value is no secret. Only the phone's rule for reading it matters.
const VALUE = 'present';

/** Android builds its question from the options of each call, so saving and reading share these. */
const optionsFor = (prompt: PersonCheckPrompt) => ({
  service: KEYCHAIN_SERVICES.personCheck,
  accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_ANY_OR_DEVICE_PASSCODE,
  authenticationPrompt: prompt,
});

/** Whether this phone has a code, a face or a fingerprint to check with. */
async function isAvailable(): Promise<boolean> {
  const [hasCode, biometry] = await Promise.all([
    Keychain.isPasscodeAuthAvailable(),
    Keychain.getSupportedBiometryType(),
  ]);
  return hasCode || biometry !== null;
}

// react-native-keychain 10 forwards errSecUserCanceled on iOS and embeds the
// BiometricPrompt user-cancel / negative-button codes in Android crypto errors.
function isCancelled(error: unknown): boolean {
  if (!(error instanceof Error && 'code' in error)) {
    return false;
  }
  const isAndroidCancel =
    error.code === 'E_CRYPTO_FAILED' && /^code: (?:10|13), msg:/.test(error.message);
  return error.code === '-128' || isAndroidCancel;
}

/** Lets the phone ask who is there. Never throws. */
async function check(prompt: PersonCheckPrompt): Promise<PersonCheckResult> {
  try {
    if (!(await isAvailable())) {
      return 'missing';
    }
    const entry = await Keychain.getGenericPassword(optionsFor(prompt));
    return entry === false ? 'missing' : 'passed';
  } catch (error) {
    if (isCancelled(error)) {
      return 'cancelled';
    }
    logger.debug('The person was not confirmed', error);
    return 'failed';
  }
}

/** Forgets the entry. Asks nothing. */
async function clear(): Promise<void> {
  await Keychain.resetGenericPassword({ service: KEYCHAIN_SERVICES.personCheck });
}

/**
 * Makes the entry and proves that the person can open it. Without a screen lock Android would save
 * it unprotected, so that is checked first. iPhones save without a question, so it is read at once.
 */
async function setUp(prompt: PersonCheckPrompt): Promise<PersonCheckResult> {
  try {
    if (!(await isAvailable())) {
      return 'missing';
    }
    await Keychain.setGenericPassword('person-check', VALUE, {
      ...optionsFor(prompt),
      accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
    });
  } catch (error) {
    if (isCancelled(error)) {
      return 'cancelled';
    }
    logger.debug('The person check was not set up', error);
    return 'failed';
  }
  const result = await check(prompt);
  if (result !== 'passed') {
    await clear();
  }
  return result;
}

/** Asks for Face ID, a fingerprint or the phone's code, through a keychain entry that needs one. */
export const personCheck = { isAvailable, setUp, check, clear };
