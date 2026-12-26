import { useAuthStore } from '@features/auth';
import { applyChanges } from '@features/notifications/utils/applyChanges';
import { createNotifications } from '@test-utils/factories/notification';

import { useChangesStore } from './changes.store';

const changes = () => useChangesStore.getState();
const rows = createNotifications(4);
const shown = () => applyChanges(rows, changes()).map((row) => [row.id, row.read]);
const unread = (id: number) => ({ id, read: false });

beforeEach(() => {
  changes().reset();
});

describe('changes of the person on top of what the server sent', () => {
  test('AC-3: a row that was read is read, and can become unread again', () => {
    changes().markRead(3);
    expect(shown()).toEqual([
      [4, false],
      [3, true],
      [2, false],
      [1, false],
    ]);
    changes().markUnread(3);
    expect(shown()[1]).toEqual([3, false]);
  });

  test('AC-4: reading all leaves what arrives later unread', () => {
    changes().setReadUpTo(3);
    expect(shown().map(([, isRead]) => isRead)).toEqual([false, true, true, true]);
  });

  test('AC-5: a held row is hidden, and Undo brings it back', () => {
    changes().hold(unread(2));
    expect(shown().map(([id]) => id)).toEqual([4, 3, 1]);
    const { restores } = changes();
    changes().restore(2);
    expect(shown().map(([id]) => id)).toEqual([4, 3, 2, 1]);
    expect(changes().restores).toBe(restores + 1);
  });

  test('AC-5: a held row is given out for sending only once, and stays hidden', () => {
    changes().hold(unread(2));
    expect(changes().takeWaiting(1)).toBe(false);
    expect(changes().takeWaiting(2)).toBe(true);
    expect(changes().takeWaiting(2)).toBe(false);
    expect(shown().map(([id]) => id)).toEqual([4, 3, 1]);
  });

  test('AC-5: a row that came back with Undo is not sent', () => {
    changes().hold(unread(2));
    changes().restore(2);
    expect(changes().takeWaiting(2)).toBe(false);
  });

  test('only an unread row is left out of the unread number', () => {
    changes().hold({ id: 1, read: true });
    expect(changes().uncountedIds.size).toBe(0);
    changes().hold(unread(2));
    expect([...changes().uncountedIds]).toEqual([2]);
  });

  test('AC-10: signing out forgets everything', () => {
    useAuthStore.setState({ status: 'signedIn' });
    changes().markRead(4);
    changes().hold(unread(2));
    useAuthStore.setState({ status: 'signedOut' });
    expect(shown().every(([, isRead]) => isRead === false)).toBe(true);
    expect(shown()).toHaveLength(4);
    expect(changes().takeWaiting(2)).toBe(false);
    expect(changes().uncountedIds.size).toBe(0);
  });
});
