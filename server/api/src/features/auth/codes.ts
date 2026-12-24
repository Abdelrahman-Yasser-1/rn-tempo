import type { CodePurpose } from '../../contract/auth.ts';
import type { AppDeps } from '../../app.ts';
import { secondsAfter } from '../../shared/clock.ts';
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

  async function verify(target: string, purpose: CodePurpose, code: string): Promise<boolean> {
    const now = clock();
    const row = await codes.first({ target, purpose });
    if (!row || row.consumedAt || row.expiresAt <= now || row.attempts >= MAX_ATTEMPTS) {
      return false;
    }
    // Counts the try before looking at the code. Of two tries at once only one counts and goes on.
    const { id, attempts, codeHash } = row;
    const counted = await codes
      .where({ id, attempts, codeHash })
      .updateAll({ attempts: attempts + 1 });
    if (counted.length === 0 || !sameHash(codeHash, keyedHash(key, code))) {
      return false;
    }
    // Another try can have come between the two steps, so only the one that marks the code gets in.
    const marked = await codes
      .where({ id, codeHash })
      .where((code) => code.consumedAt.isNull())
      .updateAll({ consumedAt: now });
    if (marked.length === 0) {
      return false;
    }
    if (purpose === 'register') {
      await db.orm.public.User.where({ email: target }).updateAll({ emailVerifiedAt: now });
    }
    return true;
  }

  return { send, verify };
}
