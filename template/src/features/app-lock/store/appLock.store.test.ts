import { useAuthStore } from '@features/auth';
import { STORAGE_KEYS } from '@services/storage/keys';
import { initStorage, storage } from '@services/storage/storage';

import { useAppLockStore } from './appLock.store';

const lock = () => useAppLockStore.getState();
const MINUTE = 60_000;

beforeEach(async () => {
  await initStorage();
  storage.clearAll();
  useAuthStore.setState({ status: 'signedIn' });
  lock().load();
});

describe('at start', () => {
  test('AC-1: is off until somebody turns it on', () => {
    expect(lock()).toMatchObject({ lockAfter: null, isLocked: false, isCovered: false });
  });

  test('AC-2: a start of the app is locked', () => {
    lock().turnOn();
    expect(lock().isLocked).toBe(false);

    lock().load();
    expect(lock()).toMatchObject({ lockAfter: 60, isLocked: true });
  });

  test('AC-2: locks nothing while nobody is signed in', () => {
    lock().turnOn();
    useAuthStore.setState({ status: 'signedOut' });
    lock().load();
    expect(lock().isLocked).toBe(false);
  });

  test('a stored value that is no choice locks at once', () => {
    storage.setString(STORAGE_KEYS.lockAfter, 'soon');
    lock().load();
    expect(lock()).toMatchObject({ lockAfter: 0, isLocked: true });
  });
});

describe('time away', () => {
  test.each([
    [0, 0, true],
    [60, MINUTE - 1, false],
    [60, MINUTE, true],
    [900, 5 * MINUTE, false],
    [900, 15 * MINUTE, true],
  ] as const)('AC-3: with %i s, %i ms away locks: %s', (seconds, away, isLocked) => {
    lock().turnOn();
    lock().setLockAfter(seconds);
    lock().leave();
    lock().comeBack(away);
    expect(lock().isLocked).toBe(isLocked);
  });

  test('AC-4: covers the app from leaving it until coming back', () => {
    lock().turnOn();
    lock().leave();
    expect(lock().isCovered).toBe(true);
    lock().comeBack(10);
    expect(lock().isCovered).toBe(false);
  });

  test('does nothing while it is off', () => {
    lock().leave();
    expect(lock().isCovered).toBe(false);
    lock().comeBack(60 * MINUTE);
    expect(lock().isLocked).toBe(false);
  });

  test('AC-3: the question of the phone itself is not leaving', () => {
    lock().turnOn();
    lock().setLockAfter(0);
    lock().setAsking(true);
    lock().leave();
    // On old phones the code screen is a screen of its own, and its answer can come first.
    lock().setAsking(false);
    lock().comeBack(8_000);
    expect(lock()).toMatchObject({ isLocked: false, isCovered: false });
  });

  test('AC-3: locks when the person left for long while the phone was asking', () => {
    lock().turnOn();
    lock().setLockAfter(0);
    lock().setAsking(true);
    lock().leave();
    lock().setAsking(false);
    lock().comeBack(2 * MINUTE);
    expect(lock().isLocked).toBe(true);
  });

  test('AC-2: coming back to a locked app asks again', () => {
    lock().turnOn();
    lock().load();
    const before = lock().askCount;
    lock().leave();
    lock().comeBack(10);
    expect(lock()).toMatchObject({ isLocked: true, askCount: before + 1 });
  });
});

describe('opening and turning off', () => {
  test('AC-2: opens', () => {
    lock().turnOn();
    lock().load();
    lock().open();
    expect(lock()).toMatchObject({ isLocked: false, lockAfter: 60 });
  });

  test('AC-6: forgets everything when turned off', () => {
    lock().turnOn();
    lock().load();
    lock().turnOff();
    expect(lock()).toMatchObject({ lockAfter: null, isLocked: false });
    lock().load();
    expect(lock().lockAfter).toBeNull();
  });
});
