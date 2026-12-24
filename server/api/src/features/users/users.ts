import type { AppDeps } from '../../app.ts';
import { violatedUnique } from '../../shared/database-errors.ts';
import { Problem } from '../../shared/problem.ts';

/** Says which field is taken. The app shows a 422 as wrong input. */
async function refuseTaken<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (error) {
    const constraint = violatedUnique(error);
    if (constraint === undefined) {
      throw error;
    }
    const path = constraint.includes('username') ? 'username' : 'email';
    throw new Problem(422, 'The request is not valid', {
      errors: [{ path, message: 'is taken' }],
    });
  }
}

type NewUser = Readonly<{
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  passwordHash: string;
}>;

type ProfileChange = Readonly<
  Partial<Record<'firstName' | 'lastName' | 'email' | 'gender' | 'image', string>>
>;

export function createUsers({ db }: Pick<AppDeps, 'db'>) {
  const users = db.orm.public.User;

  async function get(id: number) {
    const user = await users.first({ id });
    if (!user) {
      throw new Problem(404, 'Not found');
    }
    return user;
  }

  /** A new address must be confirmed again. */
  async function update(id: number, change: ProfileChange) {
    const user = await get(id);
    const isMoved = change.email !== undefined && change.email !== user.email;
    await refuseTaken(
      users
        .where({ id })
        .updateFirst({ ...change, ...(isMoved ? { emailVerifiedAt: null } : {}) })
        .then((row) => row),
    );
    return get(id);
  }

  /** Removes a person. Their rows in other tables go too: a code only knows the address. */
  async function remove(id: number): Promise<void> {
    await db.transaction(async (tx) => {
      const tables = tx.orm.public;
      const [user] = await tables.User.where({ id }).deleteAll();
      if (user) {
        await tables.OneTimeCode.where({ target: user.email }).deleteAll();
      }
    });
  }

  return {
    get,
    update,
    remove,
    add: (user: NewUser) => refuseTaken(users.create(user).then((row) => row)),
  };
}

export type Users = ReturnType<typeof createUsers>;
