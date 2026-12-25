import type { AppDeps } from '../../app.ts';
import type { Locale } from '../../contract/content.ts';
import type { Tables } from '../../shared/database.ts';
import { sendInBackground } from '../../shared/mailer.ts';
import { Problem } from '../../shared/problem.ts';
import { hashPassword, passwordMatches } from '../../shared/secrets.ts';
import { notifyPasswordChanged } from '../notifications/password-notice.ts';
import type { Codes } from './codes.ts';
import { passwordChangedMail } from './mails.ts';
import { endSessions, type Sessions } from './sessions.ts';

type Deps = Pick<AppDeps, 'db' | 'clock' | 'mailer' | 'logger'> &
  Readonly<{ codes: Codes; sessions: Sessions }>;
export type Passwords = ReturnType<typeof createPasswords>;

/** Checks passwords and changes them. A change ends every session, and the person gets a mail and a notification. */
export function createPasswords({ db, clock, mailer, logger, codes, sessions }: Deps) {
  async function replace(tables: Tables, userId: number, passwordHash: string): Promise<void> {
    await tables.User.where({ id: userId }).updateAll({ passwordHash });
    await endSessions(tables, userId, clock());
    await notifyPasswordChanged(tables, userId);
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

  const tell = (email: string, language: Locale) => {
    sendInBackground({ mailer, logger }, passwordChangedMail(email, language));
  };

  type Reset = Readonly<{ email: string; code: string; password: string }>;

  /** Says `false` when the code is wrong, used or too old. */
  async function reset({ email, code, password }: Reset, language: Locale): Promise<boolean> {
    // Slow on purpose, so it runs before the transaction, and also for a wrong code: the time that
    // the answer takes says nothing.
    const passwordHash = await hashPassword(password);
    // Never throw in here: that would undo the count of a wrong code.
    const isDone = await db.transaction(async (tx) => {
      const tables = tx.orm.public;
      const isRight = await codes.spend(tables, email, 'reset-password', code);
      const user = isRight ? await tables.User.first({ email }) : null;
      if (user) {
        await replace(tables, user.id, passwordHash);
      }
      return user !== null;
    });
    if (isDone) {
      tell(email, language);
    }
    return isDone;
  }

  /** Refuses a wrong password with 422. The app takes a 401 for an ended session. */
  async function confirm(userId: number, password: string, field: string) {
    const user = await db.orm.public.User.first({ id: userId });
    if (!(await passwordMatches(user?.passwordHash, password)) || !user) {
      throw new Problem(422, 'The password is wrong', {
        errors: [{ path: field, message: 'is wrong' }],
      });
    }
    return user;
  }

  type Change = Readonly<{ currentPassword: string; password: string }>;

  /** Answers with a new session, so that the phone in the person's hand stays signed in. */
  async function change(userId: number, body: Change, language: Locale) {
    const { email } = await confirm(userId, body.currentPassword, 'currentPassword');
    const passwordHash = await hashPassword(body.password);
    const session = await db.transaction(async (tx) => {
      const tables = tx.orm.public;
      await replace(tables, userId, passwordHash);
      return sessions.open(tables, userId);
    });
    tell(email, language);
    return session;
  }

  return { signIn, reset, confirm, change };
}
