import { createHash, randomBytes } from 'node:crypto';

import type { AccountRow, TeamStore, TeamTokenRow } from './team-store.ts';
import type { Clock } from './web-auth.ts';

export const TEAM_TOKEN_PREFIX = 'tlt_';
/** The most live tokens one account may hold. */
export const MAX_TEAM_TOKENS = 20;
const TOUCH_EVERY_MS = 60_000;

const sha256Hex = (text: string): string => createHash('sha256').update(text).digest('hex');

/** True for text shaped like a team token; a quick check before a database lookup. */
export const looksLikeTeamToken = (text: string | undefined): text is string => text !== undefined && /^tlt_[A-Za-z0-9_-]{43}$/.test(text);

/**
 * A person's own team tokens: `tlt_` plus 32 random bytes (base64url), stored as a SHA-256 hash with a short prefix to
 * recognise it in a list, and shown once when made. A token proves who its account is to the team relay (ADR-019):
 * it opens team share links and lets the account's own engine connect a share to the relay. It is not accepted by
 * the dashboard's routes, so a leaked token cannot change accounts, members or backends.
 */
export class TeamTokens {
  private readonly store: TeamStore;
  private readonly clock: Clock;

  constructor(store: TeamStore, clock: Clock = Date.now) {
    this.store = store;
    this.clock = clock;
  }

  create(accountId: number, name: string): { token: string; record: TeamTokenRow } {
    const token = `${TEAM_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
    const record = this.store.insertTeamToken({ accountId, name, prefix: token.slice(0, TEAM_TOKEN_PREFIX.length + 8), hash: sha256Hex(token), now: new Date(this.clock()).toISOString() });
    return { token, record };
  }

  /** The live, enabled account behind a presented token, or `undefined`. Records when it was last used. */
  verify(token: string | undefined): AccountRow | undefined {
    if (!looksLikeTeamToken(token)) return undefined;
    const record = this.store.teamTokenByHash(sha256Hex(token));
    if (record === undefined || record.revokedAt !== null) return undefined;
    const account = this.store.accountById(record.accountId);
    if (account === undefined || account.disabled) return undefined;
    const now = this.clock();
    if (record.lastUsedAt === null || now - Date.parse(record.lastUsedAt) >= TOUCH_EVERY_MS) this.store.touchTeamToken(record.id, new Date(now).toISOString());
    return account;
  }

  list(accountId: number): TeamTokenRow[] {
    return this.store.teamTokensOf(accountId);
  }

  liveCount(accountId: number): number {
    return this.list(accountId).filter((record) => record.revokedAt === null).length;
  }

  revoke(accountId: number, id: number): boolean {
    return this.store.revokeTeamToken(accountId, id, new Date(this.clock()).toISOString());
  }
}
