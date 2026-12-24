import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

import type { Contract } from '../../prisma/contract.d.ts';
import contractJson from '../../prisma/contract.json' with { type: 'json' };

/** Opens a connection pool. Nothing connects before the first query. */
export function createDatabase(url: string) {
  return postgres({
    contract: contractFromJson<Contract>(contractJson),
    url,
    poolOptions: { connectionTimeoutMillis: 5000, idleTimeoutMillis: 30_000 },
  });
}

export type Database = ReturnType<typeof createDatabase>;

/** The tables. Inside `db.transaction((tx) => …)` pass `tx.orm.public`, never `db.orm.public`. */
export type Tables = Database['orm']['public'];
