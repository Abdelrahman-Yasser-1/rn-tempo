import type { Role } from '../../contract/admin/roles.ts';
import type { Tables } from '../../shared/database.ts';

export type AccountDetails = Readonly<{
  email: string;
  name: string;
  role: Role;
  passwordHash: string;
  /** Sealed, see `second-factor.ts`. */
  secondFactor: string;
  /** The step of the code that proved the second factor, so that it cannot be used to sign in too. */
  lastStep: number;
}>;

/**
 * Creates the account, or gives an existing one a new password and second factor. Whoever was signed
 * in with the old ones is out. The caller checks first that this is allowed.
 */
export async function saveAccount(tables: Tables, details: AccountDetails) {
  const { email, ...change } = details;
  const fresh = { ...change, failedAttempts: 0, lockedUntil: null, disabledAt: null };
  const admin = await tables.Admin.upsert({
    create: { email, ...fresh },
    update: fresh,
    conflictOn: ['email'],
  });
  await tables.AdminSession.where({ adminId: admin.id }).deleteAll();
  await tables.AdminInvite.where({ email }).deleteAll();
  return admin;
}
