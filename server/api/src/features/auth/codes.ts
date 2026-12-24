import type { CodePurpose } from '../../contract/auth.ts';
import type { AppDeps } from '../../app.ts';
import { secondsAfter } from '../../shared/clock.ts';
import type { Tables } from '../../shared/database.ts';
import { codeMail } from './mails.ts';
import { deriveKey, keyedHash, randomCode, sameHash } from '../../shared/secrets.ts';

const LIFETIME_SECONDS = 600;
const RESEND_SECONDS = 60;
const MAX_ATTEMPTS = 5;

export type Codes = ReturnType<typeof createCodes>;

export function createCodes({ env, db, clock, mailer, logger }: AppDeps) {
  const key = deriveKey(env.AUTH_SECRET, 'code');
  const codes = db.orm.public.OneTimeCode;

  /**
   * Sends a new code, unless the last one is younger than a minute. Returns the seconds until the
   * next one. An address without an account gets the same answer and no mail.
   */
  async function send(target: string, purpose: CodePurpose, language: string): Promise<number> {
    const now = clock();
    const last = await codes.first({ target, purpose });
    if (last) {
      const next = secondsAfter(last.sentAt, RESEND_SECONDS);
      if (next > now) {
        return Math.ceil((next.getTime() - now.getTime()) / 1000);
      }
    }
    const code = randomCode();
    const fresh = {
      codeHash: keyedHash(key, code),
      sentAt: now,
      expiresAt: secondsAfter(now, LIFETIME_SECONDS),
      attempts: 0,
      consumedAt: null,
    };
    await codes.upsert({
      create: { target, purpose, ...fresh },
      update: fresh,
      conflictOn: ['target', 'purpose'],
    });
    if (await db.orm.public.User.first({ email: target })) {
      // Not awaited: a slow mail server would tell callers which addresses have an account.
      mailer.send(codeMail({ to: target, code, purpose, language })).catch((error: unknown) => {
        logger.error({ err: error }, 'mail not sent');
      });
    }
    return RESEND_SECONDS;
  }

  /**
   * The row of a code, if the code is right. It counts the try before it looks at the code: of two
   * tries at once only one counts and goes on.
   */
  async function find(tables: Tables, target: string, purpose: CodePurpose, code: string) {
    const row = await tables.OneTimeCode.first({ target, purpose });
    if (!row || row.consumedAt || row.expiresAt <= clock() || row.attempts >= MAX_ATTEMPTS) {
      return undefined;
    }
    const { id, attempts, codeHash } = row;
    const counted = await tables.OneTimeCode.where({ id, attempts, codeHash }).updateAll({
      attempts: attempts + 1,
    });
    return counted.length > 0 && sameHash(codeHash, keyedHash(key, code)) ? row : undefined;
  }

  /** Uses a code up, and says whether it was right. */
  async function spend(
    tables: Tables,
    target: string,
    purpose: CodePurpose,
    code: string,
  ): Promise<boolean> {
    const row = await find(tables, target, purpose, code);
    if (!row) {
      return false;
    }
    // Another try can have come between the two steps, so only the one that marks the code gets in.
    const marked = await tables.OneTimeCode.where({ id: row.id, codeHash: row.codeHash })
      .where((code) => code.consumedAt.isNull())
      .updateAll({ consumedAt: clock() });
    return marked.length > 0;
  }

  /** Whether a code is right. One for a new password stays valid, because the reset sends it again. */
  async function verify(target: string, purpose: CodePurpose, code: string): Promise<boolean> {
    if (purpose === 'reset-password') {
      const row = await find(db.orm.public, target, purpose, code);
      if (row) {
        // Gives the try back: only wrong codes count.
        const { id, attempts, codeHash } = row;
        await codes.where({ id, codeHash, attempts: attempts + 1 }).updateAll({ attempts });
      }
      return row !== undefined;
    }
    const isRight = await spend(db.orm.public, target, purpose, code);
    if (isRight) {
      await db.orm.public.User.where({ email: target }).updateAll({ emailVerifiedAt: clock() });
    }
    return isRight;
  }

  return { send, spend, verify };
}
