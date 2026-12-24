import type { AppDeps } from '../../app.ts';
import { hashPassword } from '../../shared/secrets.ts';
import type { Codes } from './codes.ts';
import { endSessions } from './sessions.ts';

export type Passwords = ReturnType<typeof createPasswords>;

export function createPasswords({
  db,
  clock,
  codes,
}: Pick<AppDeps, 'db' | 'clock'> & Readonly<{ codes: Codes }>) {
  /** Says `false` when the code is wrong, used or too old. */
  async function reset(email: string, code: string, password: string): Promise<boolean> {
    // Slow on purpose, so it runs before the transaction, and also for a wrong code: the time that
    // the answer takes says nothing.
    const passwordHash = await hashPassword(password);
    // Never throw in here: that would undo the count of a wrong code.
    return db.transaction(async (tx) => {
      const tables = tx.orm.public;
      const isRight = await codes.spend(tables, email, 'reset-password', code);
      const user = isRight ? await tables.User.first({ email }) : null;
      if (!user) {
        return false;
      }
      await tables.User.where({ id: user.id }).updateAll({ passwordHash });
      await endSessions(tables, user.id, clock());
      return true;
    });
  }

  return { reset };
}
