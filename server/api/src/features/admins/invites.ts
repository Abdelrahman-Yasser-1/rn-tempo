import type { AppDeps } from '../../app.ts';
import type { SignedInAdmin } from '../../shared/admin-mount.ts';
import { secondsAfter } from '../../shared/clock.ts';
import type { Tables } from '../../shared/database.ts';
import { Problem } from '../../shared/problem.ts';
import { deriveKey, hashPassword, keyedHash, randomToken } from '../../shared/secrets.ts';
import { writeAudit } from '../audit/audit.ts';
import { saveAccount } from './accounts.ts';
import { toRole, type Portal } from './admin-sessions.ts';
import type { SecondFactor } from './second-factor.ts';

const LIFETIME_DAYS = 3;

type Deps = Pick<AppDeps, 'db' | 'clock' | 'mailer' | 'logger'> &
  Readonly<{ portal: Portal; factor: SecondFactor }>;
type Acceptance = Readonly<{ token: string; name: string; password: string; code: string }>;

export type Invites = ReturnType<typeof createInvites>;

export function createInvites({ db, clock, mailer, logger, portal, factor }: Deps) {
  const key = deriveKey(portal.secret, 'admin-invite');

  /** The open invite with this token. Inside a transaction its row stays locked until the end. */
  async function find(tables: Tables, token: string) {
    const invite = await tables.AdminInvite.where({ tokenHash: keyedHash(key, token) })
      .forNoKeyUpdate()
      .first();
    if (!invite || invite.expiresAt <= clock()) {
      throw new Problem(404, 'This invite was used, withdrawn or is too old');
    }
    return invite;
  }

  /** Replaces an earlier invite to the same address. `send` mails the link. */
  async function add(
    tables: Tables,
    { email, role }: Readonly<{ email: string; role: string }>,
    by: SignedInAdmin,
  ) {
    const existing = await tables.Admin.first({ email });
    if (existing?.role === 'owner') {
      throw new Problem(409, 'It is an owner. Use `create-owner` on the command line');
    }
    const token = randomToken();
    const fresh = {
      role,
      tokenHash: keyedHash(key, token),
      secondFactor: factor.create(),
      expiresAt: secondsAfter(clock(), LIFETIME_DAYS * 24 * 3600),
    };
    const invite = await tables.AdminInvite.upsert({
      create: { email, ...fresh },
      update: fresh,
      conflictOn: ['email'],
    });
    // Behind `#`, so that the browser never sends the token to a server that writes logs.
    const link = `${portal.origin}/invite#${token}`;
    async function send(): Promise<void> {
      try {
        await mailer.send({
          to: email,
          subject: 'Your invite to the portal',
          text: `${by.name} invites you to the portal as ${role}.\n\n${link}\n\nThe link works once, for ${LIFETIME_DAYS} days. You need an authenticator app on your phone.\n`,
        });
      } catch (error) {
        logger.error({ err: error }, 'mail not sent');
        throw new Problem(502, 'The invite is saved, but the mail was not sent. Invite again');
      }
    }
    return { invite, send };
  }

  async function open(token: string) {
    const { email, role, secondFactor } = await find(db.orm.public, token);
    return { email, role: toRole(role), ...factor.setup(secondFactor, email) };
  }

  async function accept({ token, name, password, code }: Acceptance): Promise<{ email: string }> {
    await find(db.orm.public, token);
    const passwordHash = await hashPassword(password);
    return db.transaction(async (tx) => {
      const tables = tx.orm.public;
      const { email, role, secondFactor } = await find(tables, token);
      const lastStep = factor.check(secondFactor, code, null, clock());
      if (lastStep === undefined) {
        throw new Problem(422, 'The request is not valid', {
          errors: [{ path: 'code', message: 'is wrong. Check the clock of your phone' }],
        });
      }
      // It can have become an owner on the command line since the invite went out.
      const existing = await tables.Admin.first({ email });
      if (existing?.role === 'owner') {
        throw new Problem(404, 'This invite was used, withdrawn or is too old');
      }
      const account = { email, name, role: toRole(role), passwordHash, secondFactor, lastStep };
      const admin = await saveAccount(tables, account);
      await writeAudit(tables, clock(), admin, {
        action: 'invite.accept',
        target: `admin:${admin.id}`,
        changes: { role: { from: existing?.role ?? null, to: role } },
      });
      return { email };
    });
  }

  return { add, open, accept };
}
