import { randomBytes, timingSafeEqual } from 'node:crypto';
import { closeSync, constants, fchmodSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** A local backend's public API key. Kept out of backend.json and regenerated independently of app-user tokens. */
export class AccessKey {
  private readonly path: string;
  constructor(dataDir: string) { this.path = join(dataDir, 'access-key'); }
  read(): string {
    try {
      const fd = openSync(this.path, constants.O_RDONLY | constants.O_NOFOLLOW);
      let stored: string;
      try { fchmodSync(fd, 0o600); stored = readFileSync(fd, 'utf8'); }
      finally { closeSync(fd); }
      // An empty or edited file must never become the key: replace it with a fresh random one.
      return /^[0-9a-f]{64}$/.test(stored) ? stored : this.rotate();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      const key = randomBytes(32).toString('hex');
      try { writeFileSync(this.path, key, { flag: 'wx', mode: 0o600 }); }
      catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') return this.read(); throw error; }
      return key;
    }
  }
  rotate(): string {
    const key = randomBytes(32).toString('hex');
    const temp = `${this.path}.${randomBytes(8).toString('hex')}.tmp`;
    writeFileSync(temp, key, { flag: 'wx', mode: 0o600 });
    renameSync(temp, this.path);
    return key;
  }
  accepts(given: string | undefined): boolean {
    if (given === undefined || given === '') return false;
    const expected = Buffer.from(this.read());
    const actual = Buffer.from(given);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }
}
