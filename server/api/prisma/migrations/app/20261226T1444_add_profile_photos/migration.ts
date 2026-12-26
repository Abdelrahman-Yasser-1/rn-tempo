#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/49312929e56189007e45499559053d9ce755d6719087267f1b7f60f05ee3b231/contract';
import endContract from '../../snapshots/49312929e56189007e45499559053d9ce755d6719087267f1b7f60f05ee3b231/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/7f47950a3d87a04f54da52e0c626453789e64d7c710fdfd8c39e0b3a0eb38770/contract';
import startContract from '../../snapshots/7f47950a3d87a04f54da52e0c626453789e64d7c710fdfd8c39e0b3a0eb38770/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'ProfilePhoto',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['name'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ProfilePhoto',
        constraint: 'ProfilePhoto_userId_key',
        columns: ['userId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ProfilePhoto',
        foreignKey: {
          name: 'ProfilePhoto_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
