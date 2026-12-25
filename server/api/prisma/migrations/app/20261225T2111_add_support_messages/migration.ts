#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/6f269c42d617a53cb9b06c9045a58d3fed2160528366f142b5613c5014f1b1a6/contract';
import startContract from '../../snapshots/6f269c42d617a53cb9b06c9045a58d3fed2160528366f142b5613c5014f1b1a6/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/7f47950a3d87a04f54da52e0c626453789e64d7c710fdfd8c39e0b3a0eb38770/contract';
import endContract from '../../snapshots/7f47950a3d87a04f54da52e0c626453789e64d7c710fdfd8c39e0b3a0eb38770/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'SupportMessage',
        columns: [
          col('closedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('closedById', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('message', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('topic', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SupportMessage',
        index: 'SupportMessage_closedById_idx_3fbe6e44',
        columns: ['closedById'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SupportMessage',
        index: 'SupportMessage_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SupportMessage',
        foreignKey: {
          name: 'SupportMessage_closedById_fkey',
          columns: ['closedById'],
          references: { schema: 'public', table: 'Admin', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SupportMessage',
        foreignKey: {
          name: 'SupportMessage_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
