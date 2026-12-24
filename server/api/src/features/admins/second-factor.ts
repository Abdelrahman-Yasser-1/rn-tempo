import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

import { Secret, TOTP } from 'otpauth';

import { deriveKey } from '../../shared/secrets.ts';

const CIPHER = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
/** Steps of 30 seconds before and after now, for a phone whose clock is a little off. */
const DRIFT = 1;

export type SecondFactor = ReturnType<typeof createSecondFactor>;

/**
 * The six numbers of an authenticator app (TOTP, RFC 6238). The key must be readable to check a code,
 * so the database holds it encrypted instead of hashed. `issuer` is the name that the app shows.
 */
export function createSecondFactor(portalSecret: string, issuer = 'Portal') {
  const cipherKey = deriveKey(portalSecret, 'second-factor');

  function seal(key: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(CIPHER, cipherKey, iv, { authTagLength: TAG_BYTES });
    const text = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), text]).toString('base64url');
  }

  /** Throws when the value was changed, or sealed with another secret. */
  function open(sealed: string): string {
    const bytes = Buffer.from(sealed, 'base64url');
    const textStart = IV_BYTES + TAG_BYTES;
    const cipher = createDecipheriv(CIPHER, cipherKey, bytes.subarray(0, IV_BYTES), {
      authTagLength: TAG_BYTES,
    });
    cipher.setAuthTag(bytes.subarray(IV_BYTES, textStart));
    return Buffer.concat([cipher.update(bytes.subarray(textStart)), cipher.final()]).toString();
  }

  return {
    seal,
    /** A new key, ready for the database. */
    create: (): string => seal(new Secret({ size: 20 }).base32),
    /** What the admin needs once, to add the account to their app: a QR code or the key itself. */
    setup(sealed: string, email: string): { key: string; uri: string } {
      const key = open(sealed);
      return { key, uri: new TOTP({ issuer, label: email, secret: key }).toString() };
    },
    /**
     * Returns the time step of a right code, or `undefined`. Store the step and pass it as `lastStep`
     * next time: a code that somebody watched or copied is then worth nothing.
     */
    check(sealed: string, code: string, lastStep: number | null, now: Date): number | undefined {
      const totp = new TOTP({ secret: open(sealed) });
      const timestamp = now.getTime();
      const delta = totp.validate({
        token: code,
        timestamp,
        window: DRIFT,
        afterCounter: lastStep,
      });
      return delta === null ? undefined : totp.counter({ timestamp }) + delta;
    },
  };
}
