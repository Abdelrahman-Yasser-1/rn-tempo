import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

import { hash, verify } from '@node-rs/argon2';

type Job =
  'access-token' | 'refresh-token' | 'code' | 'admin-session' | 'admin-invite' | 'second-factor';

/** Different keys for different jobs. The app's come from `AUTH_SECRET`, the portal's from `PORTAL_SECRET`. */
export function deriveKey(secret: string, job: Job): Buffer {
  return createHmac('sha256', secret).update(job).digest();
}

/** What the database stores in place of a token or code. Useless without the key. */
export function keyedHash(key: Buffer, value: string): string {
  return createHmac('sha256', key).update(value).digest('hex');
}

export function sameHash(one: string, other: string): boolean {
  return one.length === other.length && timingSafeEqual(Buffer.from(one), Buffer.from(other));
}

export const randomToken = (): string => randomBytes(32).toString('base64url');

export const randomCode = (): string => randomInt(1_000_000).toString().padStart(6, '0');

/** argon2id with the library's defaults (19 MiB, 2 passes), which follow OWASP. */
export const hashPassword = (password: string): Promise<string> => hash(password);

let decoy: Promise<string> | undefined;

/** Without a user it checks a decoy, so that the answer takes as long and gives nothing away. */
export async function passwordMatches(
  passwordHash: string | undefined,
  password: string,
): Promise<boolean> {
  decoy ??= hashPassword(randomToken());
  const matches = await verify(passwordHash ?? (await decoy), password);
  return matches && passwordHash !== undefined;
}
