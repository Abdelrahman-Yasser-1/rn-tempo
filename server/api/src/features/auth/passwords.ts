import type { AppDeps } from '../../app.ts';
import type { Tables } from '../../shared/database.ts';
import { Problem } from '../../shared/problem.ts';
import { hashPassword, passwordMatches } from '../../shared/secrets.ts';
import type { Codes } from './codes.ts';
import { endSessions, type Sessions } from './sessions.ts';

type Deps = Pick<AppDeps, 'db' | 'clock'> & Readonly<{ codes: Codes; sessions: Sessions }>;
export type Passwords = ReturnType<typeof createPasswords>;

/** Checks passwords and changes them. Whoever changes one ends every session of the person. */
export function createPasswords({ db, clock, codes, sessions }: Deps) {
  async function replace(tables: Tables, userId: number, passwordHash: string): Promise<void> {
    await tables.User.where({ id: userId }).updateAll({ passwordHash });
    await endSessions(tables, userId, clock());
  }

  /** Opens a session, or returns `undefined` when the name or the password is wrong. */
  async function signIn(username: string, password: string) {
    const user = await db.orm.public.User.first({ username });
    if (!(await passwordMatches(user?.passwordHash, password)) || !user) {
      return undefined;
    }
    // The check above takes a while. If the password changed since, or the user was disabled, this
    // session would outlive the change, so it only opens while the row is still the same.
    const { id, passwordHash } = user;
    return db.transaction(async (tx) => {
      const tables = tx.orm.public;
      const now = await tables.User.where({ id, passwordHash }).forNoKeyUpdate().first();
      return now && !now.disabledAt ? { ...now, ...(await sessions.open(tables, id)) } : undefined;
    });
  }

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
      if (user) {
        await replace(tables, user.id, passwordHash);
      }
      return user !== null;
    });
  }

  /** Refuses with 422. The app takes a 401 for an ended session. */
  async function confirm(userId: number, password: string, field: string): Promise<void> {
    const user = await db.orm.public.User.first({ id: userId });
    if (!(await passwordMatches(user?.passwordHash, password))) {
      throw new Problem(422, 'The password is wrong', {
        errors: [{ path: field, message: 'is wrong' }],
      });
    }
  }

  /** Answers with a new session, so that the phone in the person's hand stays signed in. */
  async function change(userId: number, currentPassword: string, password: string) {
    await confirm(userId, currentPassword, 'currentPassword');
    const passwordHash = await hashPassword(password);
    return db.transaction(async (tx) => {
      const tables = tx.orm.public;
      await replace(tables, userId, passwordHash);
      return sessions.open(tables, userId);
    });
  }

  return { signIn, reset, confirm, change };
}
