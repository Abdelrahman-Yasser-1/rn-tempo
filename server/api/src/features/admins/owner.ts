import { z } from 'zod';

import { adminNameInput, adminPasswordInput } from '../../contract/admin/admins.ts';
import { emailInput } from '../../contract/users.ts';
import type { Clock } from '../../shared/clock.ts';
import type { Database } from '../../shared/database.ts';
import { hashPassword } from '../../shared/secrets.ts';
import { writeAudit } from '../audit/audit.ts';
import { saveAccount } from './accounts.ts';
import type { SecondFactor } from './second-factor.ts';

export const ownerInput = z.object({
  email: emailInput,
  name: adminNameInput,
  password: adminPasswordInput,
});

type Deps = Readonly<{ db: Database; clock: Clock; factor: SecondFactor }>;

/**
 * The only way to an owner. No request reaches this: whoever runs it can already write to the
 * database. For an existing address it sets a new password and second factor, and ends the sessions.
 * `askCode` shows the key and returns the code. Nothing is saved before a right one.
 */
export async function createOwner(
  { db, clock, factor }: Deps,
  { email, name, password }: z.output<typeof ownerInput>,
  askCode: (setup: { key: string; uri: string }) => Promise<string>,
): Promise<'created' | 'replaced' | 'wrong code'> {
  const secondFactor = factor.create();
  const code = await askCode(factor.setup(secondFactor, email));
  const lastStep = factor.check(secondFactor, code, null, clock());
  if (lastStep === undefined) {
    return 'wrong code';
  }
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const tables = tx.orm.public;
    const before = await tables.Admin.first({ email });
    const account = { email, name, role: 'owner', passwordHash, secondFactor, lastStep } as const;
    const { id } = await saveAccount(tables, account);
    await writeAudit(
      tables,
      clock(),
      { id: null, name: 'command line' },
      {
        action: 'admin.create-owner',
        target: `admin:${id}`,
        changes: { role: { from: before?.role ?? null, to: 'owner' } },
      },
    );
    return before ? 'replaced' : 'created';
  });
}
